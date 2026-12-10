import json
import secrets
from datetime import date, datetime, time

from fastapi import APIRouter, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app import logos
from app.mailer import send_confirmation_email
from app.models import (
    Event,
    EventRegistrationForm,
    Organization,
    Registration,
    TicketCategory,
)
from app.organizations import Database
from app.registration_forms import DEFAULT_FIELDS, validate_registration_answers
from app.ticket_pdf import build_ticket_pdf
from app.tickets import (
    get_event_registration_counts,
    validate_registration_eligibility,
)

router = APIRouter(prefix="/api", tags=["registrations"])


class PublicRegisterPayload(BaseModel):
    ticket_category_id: int = Field(ge=1)
    answers: dict[str, object] = Field(default_factory=dict)
    submission_key: str | None = Field(default=None, max_length=64)


class ReceiptEventSummary(BaseModel):
    name: str
    slug: str
    category: str
    event_date: date
    start_time: time
    end_time: time
    event_type: str
    venue: str | None
    online_event_url: str | None
    has_logo: bool


class RegistrationReceiptOut(BaseModel):
    registration_id: str
    receipt_token: str
    ticket_category_id: int
    ticket_category_name: str
    is_free: bool = True
    participant_name: str | None
    email_status: str
    email_error: str | None = None
    ticket_download_url: str
    public_event_path: str
    event: ReceiptEventSummary
    created_at: datetime


def clean_optional_str(value: object, max_len: int) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    return text[:max_len]


def extract_participant_contact(
    fields: list[dict], answers: dict[str, object]
) -> tuple[str | None, str | None, str | None]:
    """Extract searchable participant contact info using stable field IDs or field types."""
    by_id = {f["id"]: f for f in fields if isinstance(f, dict) and "id" in f}

    # Name: stable default ID 'full_name', never guessed from display labels or invented.
    name_val = None
    if "full_name" in by_id:
        name_val = clean_optional_str(answers.get("full_name"), 160)

    # Email: stable 'email' ID first, otherwise first email-type field.
    email_field = by_id.get("email")
    if not email_field or email_field.get("type") != "email":
        email_field = next(
            (f for f in fields if f.get("type") == "email" and answers.get(f["id"])),
            None,
        ) or next((f for f in fields if f.get("type") == "email"), None)
    email_val = (
        clean_optional_str(answers.get(email_field["id"]), 254) if email_field else None
    )
    if email_val:
        email_val = email_val.lower()

    # Phone: stable 'phone' ID first, otherwise first phone-type field.
    phone_field = by_id.get("phone")
    if not phone_field or phone_field.get("type") != "phone":
        phone_field = next(
            (f for f in fields if f.get("type") == "phone" and answers.get(f["id"])),
            None,
        ) or next((f for f in fields if f.get("type") == "phone"), None)
    phone_val = (
        clean_optional_str(answers.get(phone_field["id"]), 32) if phone_field else None
    )
    return name_val, email_val, phone_val


def build_answers_snapshot(fields: list[dict], answers: dict[str, object]) -> dict:
    """Persist submitted answers alongside field metadata so historical records stay intact."""
    normalized_answers: dict[str, object] = {}
    field_records: list[dict] = []
    for field in fields:
        fid = field["id"]
        ftype = field["type"]
        raw = answers.get(fid)
        if ftype == "file":
            stored_val: object = raw if isinstance(raw, dict) else None
            normalized_answers[fid] = stored_val
        elif ftype == "checkbox":
            selected = raw if isinstance(raw, list) else ([] if raw is None else [raw])
            cleaned = [str(item).strip() for item in selected if str(item).strip()]
            normalized_answers[fid] = cleaned
            stored_val = cleaned
        else:
            cleaned_text = "" if raw is None else str(raw).strip()
            normalized_answers[fid] = cleaned_text
            stored_val = cleaned_text
        field_records.append(
            {
                "id": fid,
                "label": field["label"],
                "type": ftype,
                "value": stored_val,
            }
        )
    return {"answers": normalized_answers, "fields": field_records}


def receipt_to_out(
    event: Event, category: TicketCategory, reg: Registration
) -> RegistrationReceiptOut:
    return RegistrationReceiptOut(
        registration_id=reg.registration_id,
        receipt_token=reg.receipt_token,
        ticket_category_id=category.id,
        ticket_category_name=category.name,
        is_free=True,
        participant_name=reg.participant_name,
        email_status=reg.email_status,
        email_error=reg.email_error,
        ticket_download_url=f"/api/public/registrations/{reg.receipt_token}/ticket.pdf",
        public_event_path=f"/event/{event.slug}",
        event=ReceiptEventSummary(
            name=event.name,
            slug=event.slug,
            category=event.category,
            event_date=event.event_date,
            start_time=event.start_time,
            end_time=event.end_time,
            event_type=event.event_type,
            venue=event.venue,
            online_event_url=event.online_event_url,
            has_logo=bool(event.logo),
        ),
        created_at=reg.created_at,
    )


async def parse_register_request(
    request: Request,
) -> tuple[PublicRegisterPayload, dict[str, UploadFile]]:
    content_type = (request.headers.get("content-type") or "").lower()
    if "multipart/form-data" in content_type:
        form_data = await request.form()
        try:
            raw_cat = form_data.get("ticket_category_id")
            answers_raw = form_data.get("answers_json") or "{}"
            answers_obj = json.loads(str(answers_raw))
            if not isinstance(answers_obj, dict):
                raise TypeError("Invalid answers format.")
            payload = PublicRegisterPayload(
                ticket_category_id=int(str(raw_cat)),
                answers=answers_obj,
                submission_key=clean_optional_str(form_data.get("submission_key"), 64),
            )
        except (TypeError, ValueError, json.JSONDecodeError, ValidationError):
            raise HTTPException(
                422, "Invalid registration form submission payload."
            ) from None
        uploaded_files: dict[str, UploadFile] = {}
        for key, value in form_data.multi_items():
            if (
                key.startswith("file_")
                and hasattr(value, "filename")
                and value.filename
            ):
                uploaded_files[key[5:]] = value
        return payload, uploaded_files

    try:
        raw_json = await request.json()
        return PublicRegisterPayload.model_validate(raw_json), {}
    except (ValueError, ValidationError):
        raise HTTPException(
            422, "Invalid registration form submission payload."
        ) from None


@router.post(
    "/public/events/{slug}/register",
    response_model=RegistrationReceiptOut,
    status_code=201,
)
async def register_for_public_event(
    slug: str,
    request: Request,
    response: Response,
    db: Database,
):
    body, uploaded_files = await parse_register_request(request)
    idem_raw = body.submission_key or request.headers.get("X-Idempotency-Key")
    idem = clean_optional_str(idem_raw, 64)

    # Lock the Event row so concurrent capacity checks & settings changes serialize safely.
    event = db.scalar(select(Event).where(Event.slug == slug).with_for_update())
    if not event:
        raise HTTPException(404, "Event not found.")
    org = db.get(Organization, event.organization_id)
    org_active = bool(org and org.is_active)

    if idem:
        existing = db.scalar(
            select(Registration).where(
                Registration.event_id == event.id,
                Registration.idempotency_key == idem,
            )
        )
        if existing:
            cat = db.get(TicketCategory, existing.ticket_category_id)
            if cat:
                response.status_code = 200
                return receipt_to_out(event, cat, existing)

    categories = db.scalars(
        select(TicketCategory)
        .where(TicketCategory.event_id == event.id)
        .order_by(TicketCategory.id.asc())
        .with_for_update()
    ).all()
    total_registrations, category_counts = get_event_registration_counts(db, event.id)
    chosen = validate_registration_eligibility(
        event,
        categories,
        body.ticket_category_id,
        category_counts=category_counts,
        total_registrations=total_registrations,
        org_active=org_active,
    )

    form_row = db.scalar(
        select(EventRegistrationForm).where(EventRegistrationForm.event_id == event.id)
    )
    fields = form_row.fields if form_row else DEFAULT_FIELDS
    field_by_id = {f["id"]: f for f in fields if isinstance(f, dict) and "id" in f}
    allowed_ids = set(field_by_id.keys())
    unknown_ids = (set(body.answers.keys()) | set(uploaded_files.keys())) - allowed_ids
    if unknown_ids:
        raise HTTPException(422, "Submitted form includes unrecognized fields.")

    for fid in uploaded_files:
        if field_by_id[fid].get("type") != "file":
            raise HTTPException(422, "Uploaded file does not match a file field.")

    # Validate non-file fields before persisting uploaded files to disk so invalid
    # submissions never leave orphaned files behind.
    non_file_fields = [f for f in fields if f.get("type") != "file"]
    non_file_errors = validate_registration_answers(non_file_fields, body.answers)
    if non_file_errors:
        raise HTTPException(422, next(iter(non_file_errors.values())))

    merged_answers = dict(body.answers)
    # Remove any client-forged file dicts; only server-validated uploads are stored.
    for fid, fdef in field_by_id.items():
        if fdef.get("type") == "file":
            merged_answers.pop(fid, None)

    saved_file_paths = []
    try:
        for fid, upload in uploaded_files.items():
            meta = logos.save_registration_file(upload, event.id)
            saved_file_paths.append(logos.REGISTRATION_FILES_DIR / meta["storage_name"])
            merged_answers[fid] = meta

        file_errors = validate_registration_answers(
            [f for f in fields if f.get("type") == "file"],
            merged_answers,
        )
        if file_errors:
            raise HTTPException(422, next(iter(file_errors.values())))

        participant_name, participant_email, participant_phone = (
            extract_participant_contact(fields, merged_answers)
        )
        if not participant_email:
            raise HTTPException(
                422,
                "A valid participant email address is required to send confirmation details.",
            )

        snapshot = build_answers_snapshot(fields, merged_answers)
        category_obj = next(cat for cat in categories if cat.id == chosen.id)

        reg = Registration(
            registration_id=f"EF-{datetime.now().year}-{secrets.token_hex(4).upper()}",
            receipt_token=secrets.token_urlsafe(32),
            event_id=event.id,
            ticket_category_id=category_obj.id,
            participant_name=participant_name,
            participant_email=participant_email,
            participant_phone=participant_phone,
            form_answers=snapshot,
            email_status="pending",
            idempotency_key=idem,
        )
        db.add(reg)
        db.commit()
        db.refresh(reg)
    except IntegrityError:
        db.rollback()
        for path in saved_file_paths:
            path.unlink(missing_ok=True)
        if idem:
            existing = db.scalar(
                select(Registration).where(
                    Registration.event_id == event.id,
                    Registration.idempotency_key == idem,
                )
            )
            if existing:
                cat = db.get(TicketCategory, existing.ticket_category_id)
                if cat:
                    response.status_code = 200
                    return receipt_to_out(event, cat, existing)
        raise HTTPException(
            409, "Unable to complete registration. Please retry."
        ) from None
    except Exception:
        db.rollback()
        for path in saved_file_paths:
            path.unlink(missing_ok=True)
        raise

    # Deliver confirmation email after DB transaction succeeds without rolling back booking.
    email_status, email_error = send_confirmation_email(event, category_obj, reg)
    reg.email_status = email_status
    reg.email_error = email_error
    db.commit()
    db.refresh(reg)

    return receipt_to_out(event, category_obj, reg)


def require_receipt(
    db: Database, receipt_token: str
) -> tuple[Registration, Event, TicketCategory]:
    reg = db.scalar(
        select(Registration).where(Registration.receipt_token == receipt_token)
    )
    if not reg:
        raise HTTPException(404, "Registration receipt not found.")
    event = db.get(Event, reg.event_id)
    category = db.get(TicketCategory, reg.ticket_category_id)
    if not event or not category:
        raise HTTPException(404, "Registration receipt not found.")
    return reg, event, category


@router.get(
    "/public/registrations/{receipt_token}",
    response_model=RegistrationReceiptOut,
)
def get_registration_receipt(receipt_token: str, db: Database):
    reg, event, category = require_receipt(db, receipt_token)
    return receipt_to_out(event, category, reg)


@router.get("/public/registrations/{receipt_token}/ticket.pdf")
def download_registration_ticket(receipt_token: str, db: Database):
    reg, event, category = require_receipt(db, receipt_token)
    pdf_bytes = build_ticket_pdf(event, category, reg)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="ticket-{reg.registration_id}.pdf"'
        },
    )
