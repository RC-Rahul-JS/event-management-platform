from datetime import datetime

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select

from app.auth import Current
from app.events import EventOut, event_to_out, require_owned_event
from app.models import Event, Registration, TicketCategory
from app.organizations import Database

router = APIRouter(prefix="/api", tags=["tickets"])


def normalize_naive_dt(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is not None:
        return value.astimezone().replace(tzinfo=None)
    return value


class RegistrationSettingsPayload(BaseModel):
    max_registrations: int | None = Field(default=None, ge=1, le=1_000_000)
    registration_start_at: datetime | None = None
    registration_end_at: datetime | None = None


class TicketCategoryPayload(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    capacity: int = Field(ge=1, le=1_000_000)

    @field_validator("name")
    @classmethod
    def check_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Category name is required.")
        return cleaned


class RegistrationSettingsOut(BaseModel):
    max_registrations: int | None
    registration_start_at: datetime | None
    registration_end_at: datetime | None
    registration_closed: bool


class TicketCategoryOut(BaseModel):
    id: int
    event_id: int
    name: str
    capacity: int
    is_free: bool = True
    registered_count: int
    remaining: int
    available: bool
    created_at: datetime
    updated_at: datetime


class AvailabilitySummaryOut(BaseModel):
    max_registrations: int | None
    total_registrations: int
    event_remaining: int | None
    registration_start_at: datetime | None
    registration_end_at: datetime | None
    registration_closed: bool
    state: str
    message: str
    accepting_registrations: bool


class TicketsWorkspaceOut(BaseModel):
    event: EventOut
    settings: RegistrationSettingsOut
    categories: list[TicketCategoryOut]
    availability: AvailabilitySummaryOut


def settings_to_out(event: Event) -> RegistrationSettingsOut:
    return RegistrationSettingsOut(
        max_registrations=event.max_registrations,
        registration_start_at=event.registration_start_at,
        registration_end_at=event.registration_end_at,
        registration_closed=bool(event.registration_closed),
    )


def list_event_categories(db: Database, event_id: int) -> list[TicketCategory]:
    return db.scalars(
        select(TicketCategory)
        .where(TicketCategory.event_id == event_id)
        .order_by(TicketCategory.id.asc())
    ).all()


def compute_event_availability(
    event: Event,
    categories: list[TicketCategory],
    now: datetime | None = None,
    category_counts: dict[int, int] | None = None,
    total_registrations: int = 0,
    org_active: bool = True,
) -> tuple[AvailabilitySummaryOut, list[TicketCategoryOut]]:
    """Calculate event-wide and per-category remaining seats and window eligibility.

    Designed so Phase 06 can pass locked database registration counts into the same
    eligibility check without duplicating capacity or date-window rules.
    """
    current_time = now or datetime.now()
    counts = category_counts or {}

    if event.max_registrations is not None:
        event_remaining: int | None = max(
            0, event.max_registrations - total_registrations
        )
    else:
        event_remaining = None

    # Compute raw category availability first so sold-out check sees true seat counts.
    cat_remaining_map: dict[int, tuple[int, int]] = {}
    for cat in categories:
        registered = counts.get(cat.id, 0)
        own_remaining = max(0, cat.capacity - registered)
        effective_remaining = (
            min(own_remaining, event_remaining)
            if event_remaining is not None
            else own_remaining
        )
        cat_remaining_map[cat.id] = (registered, effective_remaining)

    start_at = normalize_naive_dt(event.registration_start_at)
    end_at = normalize_naive_dt(event.registration_end_at)

    if not org_active:
        state = "unavailable"
        message = "Registrations are unavailable because the organizer account is deactivated."
        accepting = False
    elif event.moderated_by_admin or event.status == "taken_down":
        state = "taken_down"
        message = "This event has been taken down by platform administration."
        accepting = False
    elif event.status == "cancelled":
        state = "cancelled"
        message = "Registrations are unavailable because this event is cancelled."
        accepting = False
    elif event.status != "published":
        state = "unpublished"
        message = (
            "This event is currently in draft and not accepting public registrations."
        )
        accepting = False
    elif event.registration_closed:
        state = "manually_closed"
        message = "Registrations have been closed by the organizer."
        accepting = False
    elif start_at and current_time < start_at:
        state = "not_started"
        message = f"Registrations open on {start_at.strftime('%Y-%m-%d %H:%M')}."
        accepting = False
    elif end_at and current_time > end_at:
        state = "ended"
        message = "The registration window for this event has ended."
        accepting = False
    elif event_remaining is not None and event_remaining <= 0:
        state = "full"
        message = "This event has reached its maximum registration capacity."
        accepting = False
    elif not categories:
        state = "no_tickets"
        message = "No ticket categories are configured for this event."
        accepting = False
    elif all(rem <= 0 for _, rem in cat_remaining_map.values()):
        state = "sold_out"
        message = "All ticket categories have reached capacity."
        accepting = False
    else:
        state = "open"
        message = "Free registration is open."
        accepting = True

    category_outs: list[TicketCategoryOut] = []
    for cat in categories:
        registered, rem = cat_remaining_map[cat.id]
        category_outs.append(
            TicketCategoryOut(
                id=cat.id,
                event_id=cat.event_id,
                name=cat.name,
                capacity=cat.capacity,
                is_free=True,
                registered_count=registered,
                remaining=rem,
                available=accepting and rem > 0,
                created_at=cat.created_at,
                updated_at=cat.updated_at,
            )
        )

    summary = AvailabilitySummaryOut(
        max_registrations=event.max_registrations,
        total_registrations=total_registrations,
        event_remaining=event_remaining,
        registration_start_at=event.registration_start_at,
        registration_end_at=event.registration_end_at,
        registration_closed=bool(event.registration_closed),
        state=state,
        message=message,
        accepting_registrations=accepting,
    )
    return summary, category_outs


def validate_registration_eligibility(
    event: Event,
    categories: list[TicketCategory],
    category_id: int,
    now: datetime | None = None,
    category_counts: dict[int, int] | None = None,
    total_registrations: int = 0,
    org_active: bool = True,
) -> TicketCategoryOut:
    """Reusable Phase 06 guard enforcing event status, window, event cap, and category cap."""
    summary, cat_outs = compute_event_availability(
        event,
        categories,
        now=now,
        category_counts=category_counts,
        total_registrations=total_registrations,
        org_active=org_active,
    )
    if not summary.accepting_registrations:
        raise HTTPException(409, summary.message)
    chosen = next((item for item in cat_outs if item.id == category_id), None)
    if not chosen:
        raise HTTPException(404, "Ticket category not found for this event.")
    if not chosen.available or chosen.remaining <= 0:
        raise HTTPException(409, f"{chosen.name} is full.")
    return chosen


def get_event_registration_counts(
    db: Database, event_id: int
) -> tuple[int, dict[int, int]]:
    rows = db.execute(
        select(Registration.ticket_category_id, func.count(Registration.id))
        .where(Registration.event_id == event_id)
        .group_by(Registration.ticket_category_id)
    ).all()
    counts = {int(cat_id): int(cnt) for cat_id, cnt in rows}
    return sum(counts.values()), counts


def workspace_payload(db: Database, event: Event) -> TicketsWorkspaceOut:
    categories = list_event_categories(db, event.id)
    total_registrations, category_counts = get_event_registration_counts(db, event.id)
    summary, cat_outs = compute_event_availability(
        event,
        categories,
        category_counts=category_counts,
        total_registrations=total_registrations,
    )
    return TicketsWorkspaceOut(
        event=event_to_out(event, total_registrations),
        settings=settings_to_out(event),
        categories=cat_outs,
        availability=summary,
    )


def require_owned_category(
    db: Database,
    org_id: int,
    event_id: int,
    category_id: int,
    for_update: bool = False,
) -> tuple[Event, TicketCategory]:
    event = require_owned_event(db, org_id, event_id, for_update=for_update)
    query = select(TicketCategory).where(
        TicketCategory.id == category_id, TicketCategory.event_id == event.id
    )
    if for_update:
        query = query.with_for_update()
    category = db.scalar(query)
    if not category:
        raise HTTPException(404, "Ticket category not found.")
    return event, category


@router.get("/events/{event_id}/tickets", response_model=TicketsWorkspaceOut)
def get_tickets_workspace(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id)
    return workspace_payload(db, event)


@router.get(
    "/events/{event_id}/registration-settings",
    response_model=RegistrationSettingsOut,
)
def get_registration_settings(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id)
    return settings_to_out(event)


@router.put(
    "/events/{event_id}/registration-settings",
    response_model=TicketsWorkspaceOut,
)
def update_registration_settings(
    event_id: int,
    body: RegistrationSettingsPayload,
    org: Current,
    db: Database,
):
    event = require_owned_event(db, org.id, event_id, for_update=True)
    start_at = normalize_naive_dt(body.registration_start_at)
    end_at = normalize_naive_dt(body.registration_end_at)
    if (start_at is None) != (end_at is None):
        raise HTTPException(
            422,
            "Provide both registration start and end date/time together.",
        )
    if start_at and end_at and end_at <= start_at:
        raise HTTPException(
            422,
            "Registration end date and time must be after start date and time.",
        )
    total_registrations, _ = get_event_registration_counts(db, event.id)
    if (
        body.max_registrations is not None
        and body.max_registrations < total_registrations
    ):
        raise HTTPException(
            422,
            f"Maximum registrations cannot be less than existing registrations ({total_registrations}).",
        )

    event.max_registrations = body.max_registrations
    event.registration_start_at = start_at
    event.registration_end_at = end_at
    db.commit()
    db.refresh(event)
    return workspace_payload(db, event)


@router.post(
    "/events/{event_id}/tickets",
    response_model=TicketCategoryOut,
    status_code=201,
)
def create_ticket_category(
    event_id: int,
    body: TicketCategoryPayload,
    org: Current,
    db: Database,
):
    event = require_owned_event(db, org.id, event_id, for_update=True)
    existing = list_event_categories(db, event.id)
    if any(cat.name.lower() == body.name.lower() for cat in existing):
        raise HTTPException(422, "A ticket category with this name already exists.")

    category = TicketCategory(
        event_id=event.id,
        name=body.name,
        capacity=body.capacity,
    )
    db.add(category)
    db.commit()
    db.refresh(category)

    total_registrations, category_counts = get_event_registration_counts(db, event.id)
    _, cat_outs = compute_event_availability(
        event,
        [*existing, category],
        category_counts=category_counts,
        total_registrations=total_registrations,
    )
    return next(item for item in cat_outs if item.id == category.id)


@router.put(
    "/events/{event_id}/tickets/{category_id}",
    response_model=TicketCategoryOut,
)
def update_ticket_category(
    event_id: int,
    category_id: int,
    body: TicketCategoryPayload,
    org: Current,
    db: Database,
):
    event, category = require_owned_category(
        db, org.id, event_id, category_id, for_update=True
    )
    existing = list_event_categories(db, event.id)
    if any(
        cat.id != category.id and cat.name.lower() == body.name.lower()
        for cat in existing
    ):
        raise HTTPException(422, "A ticket category with this name already exists.")

    total_registrations, category_counts = get_event_registration_counts(db, event.id)
    cat_registered = category_counts.get(category.id, 0)
    if body.capacity < cat_registered:
        raise HTTPException(
            422,
            f"Category capacity cannot be less than existing registrations ({cat_registered}).",
        )

    category.name = body.name
    category.capacity = body.capacity
    db.commit()
    db.refresh(category)

    categories = list_event_categories(db, event.id)
    _, cat_outs = compute_event_availability(
        event,
        categories,
        category_counts=category_counts,
        total_registrations=total_registrations,
    )
    return next(item for item in cat_outs if item.id == category.id)


@router.delete("/events/{event_id}/tickets/{category_id}", status_code=204)
def delete_ticket_category(
    event_id: int,
    category_id: int,
    org: Current,
    db: Database,
):
    event, category = require_owned_category(
        db, org.id, event_id, category_id, for_update=True
    )
    _, category_counts = get_event_registration_counts(db, event.id)
    if category_counts.get(category.id, 0) > 0:
        raise HTTPException(
            409,
            "Cannot remove a ticket category that already has participant registrations.",
        )
    db.delete(category)
    db.commit()
