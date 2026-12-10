import csv
import io
from datetime import date, datetime, time, timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import func, or_, select

from app import logos
from app.auth import Current
from app.events import EventOut, event_to_out, require_owned_event
from app.models import (
    EventRegistrationForm,
    Registration,
    TicketCategory,
)
from app.organizations import Database
from app.tickets import (
    AvailabilitySummaryOut,
    TicketCategoryOut,
    compute_event_availability,
    get_event_registration_counts,
    list_event_categories,
)

router = APIRouter(prefix="/api", tags=["management"])

FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


class DailyRegistrationPoint(BaseModel):
    date: str
    count: int


class ParticipantSummaryOut(BaseModel):
    id: int
    registration_id: str
    ticket_category_id: int
    ticket_category_name: str
    participant_name: str | None
    participant_email: str | None
    participant_phone: str | None
    email_status: str
    created_at: datetime


class SubmittedFieldOut(BaseModel):
    id: str
    label: str
    type: str
    value: object


class ParticipantDetailOut(ParticipantSummaryOut):
    submitted_fields: list[SubmittedFieldOut]
    raw_answers: dict[str, object]


class ParticipantListOut(BaseModel):
    total_count: int
    filtered_count: int
    participants: list[ParticipantSummaryOut]


class EventStatisticsOut(BaseModel):
    event: EventOut
    total_registrations: int
    max_registrations: int | None
    event_remaining: int | None
    categories: list[TicketCategoryOut]
    availability: AvailabilitySummaryOut
    registrations_over_time: list[DailyRegistrationPoint]
    recent_registrations: list[ParticipantSummaryOut]
    public_path: str


def safe_csv_cell(value: object) -> str:
    """Format cell value and neutralize spreadsheet formula prefixes (=, +, -, @)."""
    if value is None:
        return ""
    if isinstance(value, dict):
        orig = value.get("original_name")
        text = f"Uploaded: {orig}" if orig else ""
    elif isinstance(value, list):
        text = ", ".join(str(item) for item in value if str(item).strip())
    else:
        text = str(value)
    stripped = text.lstrip()
    if text.startswith(FORMULA_PREFIXES) or stripped.startswith(FORMULA_PREFIXES):
        return "'" + text
    return text


def build_registrations_timeline(
    db: Database, event_id: int
) -> list[DailyRegistrationPoint]:
    created_dates = db.scalars(
        select(Registration.created_at)
        .where(Registration.event_id == event_id)
        .order_by(Registration.created_at.asc())
    ).all()
    if not created_dates:
        return []

    counts_by_day: dict[date, int] = {}
    for dt in created_dates:
        day = dt.date()
        counts_by_day[day] = counts_by_day.get(day, 0) + 1

    min_day = min(counts_by_day)
    max_day = max(counts_by_day)
    # Include neighboring zero-registration days when all bookings share one day,
    # and cap span at 30 days so the axis remains readable.
    if min_day == max_day:
        start_day = min_day - timedelta(days=1)
        end_day = max_day + timedelta(days=1)
    else:
        start_day = max(min_day, max_day - timedelta(days=29))
        end_day = max_day

    timeline: list[DailyRegistrationPoint] = []
    cursor = start_day
    while cursor <= end_day:
        timeline.append(
            DailyRegistrationPoint(
                date=cursor.isoformat(),
                count=counts_by_day.get(cursor, 0),
            )
        )
        cursor += timedelta(days=1)
    return timeline


def query_filtered_participants(
    db: Database,
    event_id: int,
    search: str = "",
    category_id: int | None = None,
    reg_date: date | None = None,
) -> list[tuple[Registration, str]]:
    query = (
        select(Registration, TicketCategory.name)
        .join(TicketCategory, Registration.ticket_category_id == TicketCategory.id)
        .where(Registration.event_id == event_id)
    )
    if category_id is not None:
        query = query.where(Registration.ticket_category_id == category_id)
    if reg_date is not None:
        query = query.where(
            Registration.created_at >= datetime.combine(reg_date, time.min),
            Registration.created_at <= datetime.combine(reg_date, time.max),
        )
    term = search.strip().lower()
    if term:
        query = query.where(
            or_(
                func.lower(func.coalesce(Registration.participant_name, "")).contains(
                    term
                ),
                func.lower(func.coalesce(Registration.participant_email, "")).contains(
                    term
                ),
                func.lower(func.coalesce(Registration.participant_phone, "")).contains(
                    term
                ),
            )
        )
    return db.execute(
        query.order_by(Registration.created_at.desc(), Registration.id.desc())
    ).all()


def to_participant_summary(
    reg: Registration, category_name: str
) -> ParticipantSummaryOut:
    return ParticipantSummaryOut(
        id=reg.id,
        registration_id=reg.registration_id,
        ticket_category_id=reg.ticket_category_id,
        ticket_category_name=category_name,
        participant_name=reg.participant_name,
        participant_email=reg.participant_email,
        participant_phone=reg.participant_phone,
        email_status=reg.email_status,
        created_at=reg.created_at,
    )


def extract_submitted_fields(
    reg: Registration,
) -> tuple[list[SubmittedFieldOut], dict[str, object]]:
    payload = reg.form_answers if isinstance(reg.form_answers, dict) else {}
    raw_answers = payload.get("answers")
    if not isinstance(raw_answers, dict):
        raw_answers = {}
    stored_fields = payload.get("fields")
    fields_out: list[SubmittedFieldOut] = []
    if isinstance(stored_fields, list) and stored_fields:
        for item in stored_fields:
            if not isinstance(item, dict) or "id" not in item:
                continue
            fields_out.append(
                SubmittedFieldOut(
                    id=str(item["id"]),
                    label=str(item.get("label") or item["id"]),
                    type=str(item.get("type") or "short_text"),
                    value=item.get("value", ""),
                )
            )
    else:
        for key, val in raw_answers.items():
            fields_out.append(
                SubmittedFieldOut(
                    id=str(key),
                    label=str(key),
                    type="checkbox" if isinstance(val, list) else "short_text",
                    value=val,
                )
            )
    return fields_out, raw_answers


@router.get("/events/{event_id}/statistics", response_model=EventStatisticsOut)
def get_event_statistics(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id)
    categories = list_event_categories(db, event.id)
    total_registrations, category_counts = get_event_registration_counts(db, event.id)
    summary, cat_outs = compute_event_availability(
        event,
        categories,
        category_counts=category_counts,
        total_registrations=total_registrations,
    )
    timeline = build_registrations_timeline(db, event.id)
    recent_rows = db.execute(
        select(Registration, TicketCategory.name)
        .join(TicketCategory, Registration.ticket_category_id == TicketCategory.id)
        .where(Registration.event_id == event.id)
        .order_by(Registration.created_at.desc(), Registration.id.desc())
        .limit(5)
    ).all()

    return EventStatisticsOut(
        event=event_to_out(event, total_registrations),
        total_registrations=total_registrations,
        max_registrations=event.max_registrations,
        event_remaining=summary.event_remaining,
        categories=cat_outs,
        availability=summary,
        registrations_over_time=timeline,
        recent_registrations=[
            to_participant_summary(reg, cat_name) for reg, cat_name in recent_rows
        ],
        public_path=f"/event/{event.slug}",
    )


@router.get("/events/{event_id}/participants", response_model=ParticipantListOut)
def list_event_participants(
    event_id: int,
    org: Current,
    db: Database,
    search: Annotated[str, Query(max_length=120)] = "",
    category_id: Annotated[int | None, Query(ge=1)] = None,
    reg_date: Annotated[date | None, Query()] = None,
):
    event = require_owned_event(db, org.id, event_id)
    total_count = (
        db.scalar(
            select(func.count(Registration.id)).where(Registration.event_id == event.id)
        )
        or 0
    )
    rows = query_filtered_participants(
        db, event.id, search=search, category_id=category_id, reg_date=reg_date
    )
    return ParticipantListOut(
        total_count=int(total_count),
        filtered_count=len(rows),
        participants=[to_participant_summary(reg, cat_name) for reg, cat_name in rows],
    )


@router.get("/events/{event_id}/participants/export")
def export_event_participants_csv(
    event_id: int,
    org: Current,
    db: Database,
    search: Annotated[str, Query(max_length=120)] = "",
    category_id: Annotated[int | None, Query(ge=1)] = None,
    reg_date: Annotated[date | None, Query()] = None,
):
    event = require_owned_event(db, org.id, event_id)
    rows = query_filtered_participants(
        db, event.id, search=search, category_id=category_id, reg_date=reg_date
    )

    # Order dynamic columns using the current saved form first, then any historical fields.
    column_labels: dict[str, str] = {}
    form_row = db.scalar(
        select(EventRegistrationForm).where(EventRegistrationForm.event_id == event.id)
    )
    if form_row and isinstance(form_row.fields, list):
        for item in form_row.fields:
            if isinstance(item, dict) and item.get("id"):
                column_labels[str(item["id"])] = str(item.get("label") or item["id"])

    parsed_rows: list[tuple[Registration, str, dict[str, object]]] = []
    for reg, cat_name in rows:
        fields_out, raw_answers = extract_submitted_fields(reg)
        answer_map = dict(raw_answers)
        for item in fields_out:
            column_labels.setdefault(item.id, item.label)
            answer_map.setdefault(item.id, item.value)
        parsed_rows.append((reg, cat_name, answer_map))

    dynamic_ids = list(column_labels.keys())
    headers = [
        "Registration Reference",
        "Participant Name",
        "Email",
        "Phone",
        "Ticket Category",
        "Registration Date & Time",
        *[safe_csv_cell(column_labels[fid]) for fid in dynamic_ids],
    ]

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for reg, cat_name, answer_map in parsed_rows:
        row_cells = [
            safe_csv_cell(reg.registration_id),
            safe_csv_cell(reg.participant_name),
            safe_csv_cell(reg.participant_email),
            safe_csv_cell(reg.participant_phone),
            safe_csv_cell(cat_name),
            safe_csv_cell(reg.created_at.strftime("%Y-%m-%d %H:%M:%S")),
            *[safe_csv_cell(answer_map.get(fid, "")) for fid in dynamic_ids],
        ]
        writer.writerow(row_cells)

    return Response(
        content=buf.getvalue().encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{event.slug}-participants.csv"'
        },
    )


@router.get(
    "/events/{event_id}/participants/{participant_id}",
    response_model=ParticipantDetailOut,
)
def get_event_participant_detail(
    event_id: int, participant_id: int, org: Current, db: Database
):
    event = require_owned_event(db, org.id, event_id)
    row = db.execute(
        select(Registration, TicketCategory.name)
        .join(TicketCategory, Registration.ticket_category_id == TicketCategory.id)
        .where(Registration.id == participant_id, Registration.event_id == event.id)
    ).first()
    if not row:
        raise HTTPException(404, "Participant registration not found.")
    reg, cat_name = row
    submitted_fields, raw_answers = extract_submitted_fields(reg)
    return ParticipantDetailOut(
        **to_participant_summary(reg, cat_name).model_dump(),
        submitted_fields=submitted_fields,
        raw_answers=raw_answers,
    )


@router.get("/events/{event_id}/participants/{participant_id}/files/{field_id}")
def download_participant_file(
    event_id: int,
    participant_id: int,
    field_id: str,
    org: Current,
    db: Database,
):
    event = require_owned_event(db, org.id, event_id)
    reg = db.scalar(
        select(Registration).where(
            Registration.id == participant_id, Registration.event_id == event.id
        )
    )
    if not reg:
        raise HTTPException(404, "Participant registration not found.")
    submitted_fields, raw_answers = extract_submitted_fields(reg)
    meta = raw_answers.get(field_id)
    if not isinstance(meta, dict):
        matched = next((f.value for f in submitted_fields if f.id == field_id), None)
        meta = matched if isinstance(matched, dict) else None
    if not isinstance(meta, dict) or not meta.get("storage_name"):
        raise HTTPException(404, "Uploaded file not found.")

    storage_name = str(meta["storage_name"])
    if not storage_name.startswith(f"ev{event.id}_"):
        raise HTTPException(404, "Uploaded file not found.")
    path = logos.REGISTRATION_FILES_DIR / storage_name
    if not path.is_file():
        raise HTTPException(404, "Uploaded file unavailable.")

    download_name = str(meta.get("original_name") or storage_name).replace('"', "")
    media_type = str(meta.get("content_type") or "application/octet-stream")
    return FileResponse(
        path,
        media_type=media_type,
        filename=download_name,
    )
