from datetime import date, time

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import select

from app import logos
from app.auth import Current
from app.events import EventOut, event_to_out, require_owned_event
from app.landing_pages import (
    ThemeSettings,
    build_default_landing_page,
    extract_owned_media_names,
)
from app.models import (
    Event,
    EventLandingPage,
    EventRegistrationForm,
    Organization,
    TicketCategory,
)
from app.organizations import Database
from app.registration_forms import DEFAULT_FIELDS, FormFieldConfig
from app.tickets import (
    AvailabilitySummaryOut,
    TicketCategoryOut,
    compute_event_availability,
    get_event_registration_counts,
    list_event_categories,
    normalize_naive_dt,
)

router = APIRouter(prefix="/api", tags=["publishing"])


class ReadinessItem(BaseModel):
    key: str
    label: str
    ready: bool
    message: str
    link: str


class PublishStatusOut(BaseModel):
    event: EventOut
    readiness: list[ReadinessItem]
    can_publish: bool
    public_path: str
    availability: AvailabilitySummaryOut


class PublicEventSummary(BaseModel):
    id: int
    name: str
    slug: str
    description: str
    category: str
    event_date: date
    start_time: time
    end_time: time
    event_type: str
    venue: str | None
    online_event_url: str | None
    promo_video_url: str | None = None
    organizer_name: str
    contact_email: str
    contact_phone: str
    has_banner: bool
    has_logo: bool
    gallery_images: list[str] = []
    status: str


class PublicLandingData(BaseModel):
    template: str
    heading: str
    subheading: str
    description: str
    highlights: list[str]
    banner: str | None
    theme_settings: ThemeSettings
    sections: list[dict]


class PublicEventPageOut(BaseModel):
    event: PublicEventSummary
    landing: PublicLandingData
    registration_fields: list[FormFieldConfig]
    categories: list[TicketCategoryOut]
    availability: AvailabilitySummaryOut


def evaluate_publish_readiness(
    db: Database, event: Event, categories: list[TicketCategory]
) -> tuple[list[ReadinessItem], bool]:
    has_location = bool(
        (event.event_type == "offline" and (event.venue or "").strip())
        or (event.event_type == "online" and (event.online_event_url or "").strip())
    )
    details_ok = bool(
        event.name.strip()
        and event.description.strip()
        and event.category.strip()
        and event.end_time > event.start_time
        and has_location
        and event.organizer_name.strip()
        and event.contact_email.strip()
        and event.contact_phone.strip()
    )

    landing = db.scalar(
        select(EventLandingPage).where(EventLandingPage.event_id == event.id)
    )
    landing_ok = bool(
        landing
        and (landing.heading or "").strip()
        and (landing.description or "").strip()
    )

    reg_form = db.scalar(
        select(EventRegistrationForm).where(EventRegistrationForm.event_id == event.id)
    )
    has_fields = bool(
        reg_form and isinstance(reg_form.fields, list) and reg_form.fields
    )
    has_required_email = bool(
        has_fields
        and any(
            isinstance(item, dict)
            and item.get("type") == "email"
            and bool(item.get("required"))
            for item in reg_form.fields
        )
    )
    form_ok = has_fields and has_required_email
    if not has_fields:
        form_msg = "Save at least one field in Registration Form."
    elif not has_required_email:
        form_msg = "Keep or add a required Email field in Registration Form so confirmation emails can be sent."
    else:
        form_msg = f"{len(reg_form.fields)} registration field(s) saved."

    start_at = normalize_naive_dt(event.registration_start_at)
    end_at = normalize_naive_dt(event.registration_end_at)
    settings_ok = bool(
        event.max_registrations is not None
        and event.max_registrations >= 1
        and start_at is not None
        and end_at is not None
        and end_at > start_at
    )
    tickets_ok = bool(len(categories) >= 1 and settings_ok)

    if len(categories) == 0 and not settings_ok:
        tickets_msg = "Add at least one ticket category and configure capacity and registration dates."
    elif len(categories) == 0:
        tickets_msg = "Add at least one free ticket category in the Tickets step."
    elif not settings_ok:
        tickets_msg = (
            "Set maximum registrations and valid registration start/end dates."
        )
    else:
        tickets_msg = f"{len(categories)} ticket categor{'y' if len(categories) == 1 else 'ies'} and capacity settings saved."

    readiness = [
        ReadinessItem(
            key="event_details",
            label="Event details",
            ready=details_ok,
            message="Core event details, schedule, and organizer contact are complete."
            if details_ok
            else "Complete all required fields in Event Details.",
            link=f"/events/{event.id}/edit",
        ),
        ReadinessItem(
            key="landing_page",
            label="Landing page",
            ready=landing_ok,
            message="Custom landing page configuration is saved."
            if landing_ok
            else "Review and save your event landing page before publishing.",
            link=f"/events/{event.id}/landing-page",
        ),
        ReadinessItem(
            key="registration_form",
            label="Registration form",
            ready=form_ok,
            message=form_msg,
            link=f"/events/{event.id}/registration-form",
        ),
        ReadinessItem(
            key="tickets",
            label="Tickets & capacity",
            ready=tickets_ok,
            message=tickets_msg,
            link=f"/events/{event.id}/tickets",
        ),
    ]
    can_publish = (
        event.status != "cancelled"
        and not event.moderated_by_admin
        and all(item.ready for item in readiness)
    )
    return readiness, can_publish


def build_publish_status(db: Database, event: Event) -> PublishStatusOut:
    categories = list_event_categories(db, event.id)
    readiness, can_publish = evaluate_publish_readiness(db, event, categories)
    total_registrations, category_counts = get_event_registration_counts(db, event.id)
    summary, _ = compute_event_availability(
        event,
        categories,
        category_counts=category_counts,
        total_registrations=total_registrations,
    )
    return PublishStatusOut(
        event=event_to_out(event, total_registrations),
        readiness=readiness,
        can_publish=can_publish,
        public_path=f"/event/{event.slug}",
        availability=summary,
    )


@router.get("/events/{event_id}/publish-status", response_model=PublishStatusOut)
def get_publish_status(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id)
    return build_publish_status(db, event)


@router.post("/events/{event_id}/publish", response_model=PublishStatusOut)
def publish_event(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id, for_update=True)
    if event.moderated_by_admin or event.status == "taken_down":
        raise HTTPException(
            403,
            "This event was taken down by platform administration and cannot be republished.",
        )
    if event.status == "cancelled":
        raise HTTPException(422, "Cancelled events cannot be published.")
    categories = list_event_categories(db, event.id)
    readiness, can_publish = evaluate_publish_readiness(db, event, categories)
    if not can_publish:
        missing = [item.message for item in readiness if not item.ready]
        raise HTTPException(422, " ".join(missing))
    event.status = "published"
    db.commit()
    db.refresh(event)
    return build_publish_status(db, event)


@router.post("/events/{event_id}/unpublish", response_model=PublishStatusOut)
def unpublish_event(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id, for_update=True)
    if event.moderated_by_admin or event.status == "taken_down":
        raise HTTPException(
            403,
            "This event was taken down by platform administration.",
        )
    if event.status == "cancelled":
        raise HTTPException(422, "Cancelled events cannot be unpublished.")
    event.status = "draft"
    db.commit()
    db.refresh(event)
    return build_publish_status(db, event)


@router.post("/events/{event_id}/registration-close", response_model=PublishStatusOut)
def close_event_registrations(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id, for_update=True)
    if event.status == "cancelled":
        raise HTTPException(422, "Cancelled events cannot change registration state.")
    # Manual close must keep the published landing page visible.
    event.registration_closed = True
    db.commit()
    db.refresh(event)
    return build_publish_status(db, event)


@router.post("/events/{event_id}/registration-open", response_model=PublishStatusOut)
def reopen_event_registrations(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id, for_update=True)
    if event.moderated_by_admin or event.status == "taken_down":
        raise HTTPException(
            403,
            "This event was taken down by platform administration.",
        )
    if event.status == "cancelled":
        raise HTTPException(422, "Cancelled events cannot accept registrations.")
    event.registration_closed = False
    db.commit()
    db.refresh(event)
    return build_publish_status(db, event)


@router.post("/events/{event_id}/cancel", response_model=PublishStatusOut)
def cancel_event(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id, for_update=True)
    # Cancelling stops public visibility and all future registrations while preserving records.
    event.status = "cancelled"
    event.registration_closed = True
    db.commit()
    db.refresh(event)
    return build_publish_status(db, event)


def require_published_event(db: Database, slug: str) -> Event:
    event = db.scalar(
        select(Event)
        .join(Organization, Event.organization_id == Organization.id)
        .where(
            Event.slug == slug,
            Event.status == "published",
            Event.moderated_by_admin.is_(False),
            Organization.is_active.is_(True),
        )
    )
    if not event:
        raise HTTPException(404, "Event not found.")
    return event


@router.get("/public/events/{slug}", response_model=PublicEventPageOut)
def get_public_event_page(slug: str, db: Database):
    event = require_published_event(db, slug)
    landing_row = db.scalar(
        select(EventLandingPage).where(EventLandingPage.event_id == event.id)
    )
    if landing_row:
        landing = PublicLandingData(
            template=landing_row.template,
            heading=landing_row.heading,
            subheading=landing_row.subheading,
            description=landing_row.description,
            highlights=landing_row.highlights or [],
            banner=landing_row.banner,
            theme_settings=ThemeSettings(**landing_row.theme_settings),
            sections=landing_row.sections or [],
        )
    else:
        default_lp = build_default_landing_page(event)
        landing = PublicLandingData(
            template=default_lp.template,
            heading=default_lp.heading,
            subheading=default_lp.subheading,
            description=default_lp.description,
            highlights=default_lp.highlights,
            banner=default_lp.banner,
            theme_settings=default_lp.theme_settings,
            sections=default_lp.sections,
        )

    form_row = db.scalar(
        select(EventRegistrationForm).where(EventRegistrationForm.event_id == event.id)
    )
    fields = form_row.fields if form_row else DEFAULT_FIELDS
    categories = list_event_categories(db, event.id)
    total_registrations, category_counts = get_event_registration_counts(db, event.id)
    summary, cat_outs = compute_event_availability(
        event,
        categories,
        category_counts=category_counts,
        total_registrations=total_registrations,
    )

    return PublicEventPageOut(
        event=PublicEventSummary(
            id=event.id,
            name=event.name,
            slug=event.slug,
            description=event.description,
            category=event.category,
            event_date=event.event_date,
            start_time=event.start_time,
            end_time=event.end_time,
            event_type=event.event_type,
            venue=event.venue,
            online_event_url=event.online_event_url,
            promo_video_url=event.promo_video_url,
            organizer_name=event.organizer_name,
            contact_email=event.contact_email,
            contact_phone=event.contact_phone,
            has_banner=bool(event.banner),
            has_logo=bool(event.logo),
            gallery_images=list(event.gallery_images or []),
            status=event.status,
        ),
        landing=landing,
        registration_fields=[FormFieldConfig(**item) for item in fields],
        categories=cat_outs,
        availability=summary,
    )


@router.get("/public/events/{slug}/logo")
def get_public_event_logo(slug: str, db: Database):
    event = require_published_event(db, slug)
    if not event.logo:
        raise HTTPException(404, "Event logo unavailable.")
    path = logos.EVENT_MEDIA_DIR / event.logo
    if not path.is_file():
        raise HTTPException(404, "Event logo unavailable.")
    return FileResponse(path, media_type="image/png")


@router.get("/public/events/{slug}/images/{filename}")
def get_public_event_image(slug: str, filename: str, db: Database):
    event = require_published_event(db, slug)
    landing_row = db.scalar(
        select(EventLandingPage).where(EventLandingPage.event_id == event.id)
    )
    allowed: set[str] = set()
    if event.banner:
        allowed.add(event.banner)
    for gallery_img in event.gallery_images or []:
        allowed.add(gallery_img)
    if landing_row:
        if landing_row.banner:
            allowed.add(landing_row.banner)
        allowed.update(
            extract_owned_media_names(
                event.id, landing_row.banner, landing_row.sections or []
            )
        )
    if filename not in allowed:
        raise HTTPException(404, "Image unavailable.")
    path = logos.EVENT_MEDIA_DIR / filename
    if not path.is_file():
        raise HTTPException(404, "Image unavailable.")
    return FileResponse(path, media_type="image/png")
