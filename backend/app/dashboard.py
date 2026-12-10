from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import func, select

from app.auth import Current
from app.events import EventOut, event_to_out, is_upcoming
from app.models import Event, Registration, TicketCategory
from app.organizations import Database

router = APIRouter(prefix="/api", tags=["dashboard"])


class DashboardStats(BaseModel):
    total_events: int
    active_events: int
    upcoming_count: int
    past_count: int
    total_registrations: int


class RecentRegistrationItem(BaseModel):
    id: int
    registration_id: str
    event_id: int
    event_name: str
    ticket_category_name: str
    participant_name: str | None
    participant_email: str | None
    created_at: datetime


class DashboardOut(BaseModel):
    stats: DashboardStats
    upcoming_events: list[EventOut]
    past_events: list[EventOut]
    recent_registrations: list[RecentRegistrationItem]


@router.get("/dashboard", response_model=DashboardOut)
def dashboard_summary(org: Current, db: Database):
    events = db.scalars(
        select(Event)
        .where(Event.organization_id == org.id)
        .order_by(Event.event_date.asc(), Event.start_time.asc(), Event.id.asc())
    ).all()
    event_ids = [ev.id for ev in events]
    event_counts: dict[int, int] = {}
    recent_items: list[RecentRegistrationItem] = []

    if event_ids:
        count_rows = db.execute(
            select(Registration.event_id, func.count(Registration.id))
            .where(Registration.event_id.in_(event_ids))
            .group_by(Registration.event_id)
        ).all()
        event_counts = {int(eid): int(cnt) for eid, cnt in count_rows}

        recent_rows = db.execute(
            select(
                Registration,
                Event.name,
                TicketCategory.name,
            )
            .join(Event, Registration.event_id == Event.id)
            .join(TicketCategory, Registration.ticket_category_id == TicketCategory.id)
            .where(Event.organization_id == org.id)
            .order_by(Registration.created_at.desc(), Registration.id.desc())
            .limit(8)
        ).all()
        for reg, event_name, category_name in recent_rows:
            recent_items.append(
                RecentRegistrationItem(
                    id=reg.id,
                    registration_id=reg.registration_id,
                    event_id=reg.event_id,
                    event_name=event_name,
                    ticket_category_name=category_name,
                    participant_name=reg.participant_name,
                    participant_email=reg.participant_email,
                    created_at=reg.created_at,
                )
            )

    now = datetime.now()
    upcoming = [ev for ev in events if is_upcoming(ev, now)]
    past = [ev for ev in reversed(events) if not is_upcoming(ev, now)]
    # Draft events must not count as active published events.
    active_count = sum(1 for ev in upcoming if ev.status == "published")
    total_registrations = sum(event_counts.values())

    return DashboardOut(
        stats=DashboardStats(
            total_events=len(events),
            active_events=active_count,
            upcoming_count=len(upcoming),
            past_count=len(past),
            total_registrations=total_registrations,
        ),
        upcoming_events=[
            event_to_out(ev, event_counts.get(ev.id, 0)) for ev in upcoming
        ],
        past_events=[event_to_out(ev, event_counts.get(ev.id, 0)) for ev in past],
        recent_registrations=recent_items,
    )
