from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import select

from app.auth import Current
from app.events import EventOut, event_to_out, is_upcoming
from app.models import Event
from app.organizations import Database

router = APIRouter(prefix="/api", tags=["dashboard"])


class DashboardStats(BaseModel):
    total_events: int
    active_events: int
    upcoming_count: int
    past_count: int
    total_registrations: int


class DashboardOut(BaseModel):
    stats: DashboardStats
    upcoming_events: list[EventOut]
    past_events: list[EventOut]
    recent_registrations: list[dict]


@router.get("/dashboard", response_model=DashboardOut)
def dashboard_summary(org: Current, db: Database):
    events = db.scalars(
        select(Event)
        .where(Event.organization_id == org.id)
        .order_by(Event.event_date.asc(), Event.start_time.asc(), Event.id.asc())
    ).all()
    now = datetime.now()
    upcoming = [ev for ev in events if is_upcoming(ev, now)]
    past = [ev for ev in reversed(events) if not is_upcoming(ev, now)]
    # Draft events must not count as active published events.
    active_count = sum(1 for ev in upcoming if ev.status == "published")
    return DashboardOut(
        stats=DashboardStats(
            total_events=len(events),
            active_events=active_count,
            upcoming_count=len(upcoming),
            past_count=len(past),
            total_registrations=0,
        ),
        upcoming_events=[event_to_out(ev) for ev in upcoming],
        past_events=[event_to_out(ev) for ev in past],
        recent_registrations=[],
    )
