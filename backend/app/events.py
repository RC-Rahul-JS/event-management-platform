import re
from datetime import date, datetime, time
from pathlib import Path
from typing import Annotated, Literal
from urllib.parse import urlparse

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, EmailStr
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app import logos
from app.auth import Current
from app.models import Event, Registration
from app.organizations import Database
from app.validation import validate_phone

router = APIRouter(prefix="/api", tags=["events"])


class EventOut(BaseModel):
    id: int
    organization_id: int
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
    max_registrations: int | None
    registration_start_at: datetime | None
    registration_end_at: datetime | None
    registration_closed: bool
    moderated_by_admin: bool = False
    registrations_count: int = 0
    created_at: datetime
    updated_at: datetime


def slugify_event_name(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    base = (base or "event")[:140].strip("-")
    return base or "event"


def generate_unique_slug(
    db: Database, name: str, exclude_event_id: int | None = None
) -> str:
    base = slugify_event_name(name)
    candidate = base
    suffix = 2
    while True:
        query = select(Event.id).where(Event.slug == candidate)
        if exclude_event_id is not None:
            query = query.where(Event.id != exclude_event_id)
        if not db.scalar(query):
            return candidate
        candidate = f"{base[:140]}-{suffix}"
        suffix += 1


def event_to_out(event: Event, registrations_count: int = 0) -> EventOut:
    return EventOut(
        id=event.id,
        organization_id=event.organization_id,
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
        max_registrations=event.max_registrations,
        registration_start_at=event.registration_start_at,
        registration_end_at=event.registration_end_at,
        registration_closed=bool(event.registration_closed),
        moderated_by_admin=bool(event.moderated_by_admin),
        registrations_count=registrations_count,
        created_at=event.created_at,
        updated_at=event.updated_at,
    )


def is_upcoming(event: Event, now: datetime) -> bool:
    return datetime.combine(event.event_date, event.end_time) >= now


def require_owned_event(
    db: Database, org_id: int, event_id: int, for_update: bool = False
) -> Event:
    query = select(Event).where(Event.id == event_id, Event.organization_id == org_id)
    if for_update:
        query = query.with_for_update()
    event = db.scalar(query)
    if not event:
        raise HTTPException(404, "Event not found.")
    return event


def has_upload(upload: UploadFile | None) -> bool:
    if upload is None or not upload.filename:
        return False
    pos = upload.file.tell()
    chunk = upload.file.read(1)
    upload.file.seek(pos)
    return bool(chunk)


def validate_http_url(value: str | None, required: bool) -> str | None:
    cleaned = (value or "").strip()
    if not cleaned:
        if required:
            raise HTTPException(422, "Online event URL is required for online events.")
        return None
    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(422, "Enter a valid URL starting with http:// or https://.")
    return cleaned


def validate_event_fields(
    name: str,
    description: str,
    category: str,
    event_date: date,
    start_time: time,
    end_time: time,
    event_type: str,
    venue: str | None,
    online_event_url: str | None,
    organizer_name: str,
    contact_email: str,
    contact_phone: str,
    promo_video_url: str | None = None,
) -> dict:
    clean_name = name.strip()
    clean_description = description.strip()
    clean_category = category.strip()
    clean_organizer = organizer_name.strip()
    clean_type = event_type.strip().lower()
    clean_venue = (venue or "").strip() or None
    if not clean_name or not clean_description or not clean_category:
        raise HTTPException(422, "Event name, category, and description are required.")
    if not clean_organizer:
        raise HTTPException(422, "Organizer name is required.")
    if clean_type not in {"online", "offline"}:
        raise HTTPException(422, "Event type must be online or offline.")
    if end_time <= start_time:
        raise HTTPException(422, "End time must be after start time.")
    if clean_type == "offline" and not clean_venue:
        raise HTTPException(422, "Venue is required for offline events.")
    clean_url = validate_http_url(online_event_url, required=(clean_type == "online"))
    clean_promo_url = validate_http_url(promo_video_url, required=False)
    return {
        "name": clean_name,
        "description": clean_description,
        "category": clean_category,
        "event_date": event_date,
        "start_time": start_time,
        "end_time": end_time,
        "event_type": clean_type,
        "venue": clean_venue,
        "online_event_url": clean_url,
        "promo_video_url": clean_promo_url,
        "organizer_name": clean_organizer,
        "contact_email": contact_email.strip().lower(),
        "contact_phone": validate_phone(contact_phone),
    }


MAX_GALLERY_IMAGES = 6


def save_gallery_uploads(
    uploads: list[UploadFile] | None, existing_count: int = 0
) -> list[Path]:
    active_uploads = [item for item in (uploads or []) if has_upload(item)]
    if existing_count + len(active_uploads) > MAX_GALLERY_IMAGES:
        raise HTTPException(
            422, f"Upload up to {MAX_GALLERY_IMAGES} additional event images."
        )
    saved: list[Path] = []
    try:
        for upload in active_uploads:
            saved.append(logos.save_event_image(upload, "gallery", prefix="gal_"))
    except Exception:
        for path in saved:
            path.unlink(missing_ok=True)
        raise
    return saved


def save_optional_media(
    banner: UploadFile | None, logo: UploadFile | None
) -> tuple[Path | None, Path | None]:
    banner_path: Path | None = None
    logo_path: Path | None = None
    try:
        if has_upload(banner):
            banner_path = logos.save_event_image(banner, "banner")
        if has_upload(logo):
            logo_path = logos.save_event_image(logo, "logo")
    except Exception:
        if banner_path:
            banner_path.unlink(missing_ok=True)
        raise
    return banner_path, logo_path


def remove_media_file(filename: str | None) -> None:
    if filename:
        (logos.EVENT_MEDIA_DIR / filename).unlink(missing_ok=True)


@router.get("/events", response_model=list[EventOut])
def list_events(
    org: Current,
    db: Database,
    search: Annotated[str, Query(max_length=120)] = "",
    status: Annotated[
        Literal["all", "draft", "published", "closed", "cancelled", "taken_down"],
        Query(),
    ] = "all",
    scope: Annotated[Literal["all", "upcoming", "past"], Query()] = "all",
):
    query = select(Event).where(Event.organization_id == org.id)
    if status != "all":
        query = query.where(Event.status == status)
    events = db.scalars(
        query.order_by(
            Event.event_date.desc(), Event.start_time.desc(), Event.id.desc()
        )
    ).all()
    now = datetime.now()
    if scope == "upcoming":
        events = sorted(
            (ev for ev in events if is_upcoming(ev, now)),
            key=lambda ev: (ev.event_date, ev.start_time, ev.id),
        )
    elif scope == "past":
        events = [ev for ev in events if not is_upcoming(ev, now)]
    term = search.strip().lower()
    if term:
        events = [
            ev
            for ev in events
            if term in ev.name.lower()
            or term in ev.category.lower()
            or (ev.venue and term in ev.venue.lower())
        ]
    event_ids = [ev.id for ev in events]
    counts: dict[int, int] = {}
    if event_ids:
        rows = db.execute(
            select(Registration.event_id, func.count(Registration.id))
            .where(Registration.event_id.in_(event_ids))
            .group_by(Registration.event_id)
        ).all()
        counts = dict(rows)
    return [event_to_out(ev, counts.get(ev.id, 0)) for ev in events]


@router.post("/events", response_model=EventOut, status_code=201)
def create_event(
    org: Current,
    db: Database,
    name: Annotated[str, Form(max_length=160)],
    description: Annotated[str, Form(max_length=4000)],
    category: Annotated[str, Form(max_length=80)],
    event_date: Annotated[date, Form()],
    start_time: Annotated[time, Form()],
    end_time: Annotated[time, Form()],
    event_type: Annotated[str, Form(max_length=16)],
    organizer_name: Annotated[str, Form(max_length=120)],
    contact_email: Annotated[EmailStr, Form(max_length=254)],
    contact_phone: Annotated[str, Form(max_length=32)],
    venue: Annotated[str | None, Form(max_length=255)] = None,
    online_event_url: Annotated[str | None, Form(max_length=500)] = None,
    promo_video_url: Annotated[str | None, Form(max_length=500)] = None,
    banner: Annotated[UploadFile | None, File()] = None,
    logo: Annotated[UploadFile | None, File()] = None,
    gallery_images: Annotated[list[UploadFile] | None, File()] = None,
):
    fields = validate_event_fields(
        name,
        description,
        category,
        event_date,
        start_time,
        end_time,
        event_type,
        venue,
        online_event_url,
        organizer_name,
        contact_email,
        contact_phone,
        promo_video_url=promo_video_url,
    )
    banner_path, logo_path = save_optional_media(banner, logo)
    try:
        gallery_paths = save_gallery_uploads(gallery_images)
    except Exception:
        if banner_path:
            banner_path.unlink(missing_ok=True)
        if logo_path:
            logo_path.unlink(missing_ok=True)
        raise
    slug = generate_unique_slug(db, fields["name"])
    event = Event(
        organization_id=org.id,
        slug=slug,
        banner=banner_path.name if banner_path else None,
        logo=logo_path.name if logo_path else None,
        gallery_images=[path.name for path in gallery_paths],
        status="draft",
        **fields,
    )
    try:
        db.add(event)
        db.commit()
        db.refresh(event)
    except IntegrityError:
        db.rollback()
        event.slug = f"{slugify_event_name(fields['name'])[:130]}-{int(datetime.now().timestamp() * 1000)}"
        try:
            db.add(event)
            db.commit()
            db.refresh(event)
        except Exception:
            db.rollback()
            if banner_path:
                banner_path.unlink(missing_ok=True)
            if logo_path:
                logo_path.unlink(missing_ok=True)
            for path in gallery_paths:
                path.unlink(missing_ok=True)
            raise
    except Exception:
        db.rollback()
        if banner_path:
            banner_path.unlink(missing_ok=True)
        if logo_path:
            logo_path.unlink(missing_ok=True)
        for path in gallery_paths:
            path.unlink(missing_ok=True)
        raise
    return event_to_out(event)


@router.get("/events/{event_id}", response_model=EventOut)
def get_event(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id)
    count = (
        db.scalar(
            select(func.count(Registration.id)).where(Registration.event_id == event.id)
        )
        or 0
    )
    return event_to_out(event, count)


@router.put("/events/{event_id}", response_model=EventOut)
def update_event(
    event_id: int,
    org: Current,
    db: Database,
    name: Annotated[str, Form(max_length=160)],
    description: Annotated[str, Form(max_length=4000)],
    category: Annotated[str, Form(max_length=80)],
    event_date: Annotated[date, Form()],
    start_time: Annotated[time, Form()],
    end_time: Annotated[time, Form()],
    event_type: Annotated[str, Form(max_length=16)],
    organizer_name: Annotated[str, Form(max_length=120)],
    contact_email: Annotated[EmailStr, Form(max_length=254)],
    contact_phone: Annotated[str, Form(max_length=32)],
    venue: Annotated[str | None, Form(max_length=255)] = None,
    online_event_url: Annotated[str | None, Form(max_length=500)] = None,
    promo_video_url: Annotated[str | None, Form(max_length=500)] = None,
    remove_banner: Annotated[bool, Form()] = False,
    remove_logo: Annotated[bool, Form()] = False,
    remove_gallery_images: Annotated[list[str] | None, Form()] = None,
    banner: Annotated[UploadFile | None, File()] = None,
    logo: Annotated[UploadFile | None, File()] = None,
    gallery_images: Annotated[list[UploadFile] | None, File()] = None,
):
    event = require_owned_event(db, org.id, event_id)
    fields = validate_event_fields(
        name,
        description,
        category,
        event_date,
        start_time,
        end_time,
        event_type,
        venue,
        online_event_url,
        organizer_name,
        contact_email,
        contact_phone,
        promo_video_url=promo_video_url,
    )
    remove_set = set(remove_gallery_images or [])
    existing_gallery = list(event.gallery_images or [])
    kept_gallery = [fn for fn in existing_gallery if fn not in remove_set]
    removed_gallery = [fn for fn in existing_gallery if fn in remove_set]

    new_banner, new_logo = save_optional_media(banner, logo)
    try:
        new_gallery_paths = save_gallery_uploads(
            gallery_images, existing_count=len(kept_gallery)
        )
    except Exception:
        if new_banner:
            new_banner.unlink(missing_ok=True)
        if new_logo:
            new_logo.unlink(missing_ok=True)
        raise

    old_banner = event.banner
    old_logo = event.logo
    for key, value in fields.items():
        setattr(event, key, value)
    if new_banner:
        event.banner = new_banner.name
    elif remove_banner:
        event.banner = None
    if new_logo:
        event.logo = new_logo.name
    elif remove_logo:
        event.logo = None
    event.gallery_images = [*kept_gallery, *[path.name for path in new_gallery_paths]]
    try:
        db.commit()
        db.refresh(event)
    except Exception:
        db.rollback()
        if new_banner:
            new_banner.unlink(missing_ok=True)
        if new_logo:
            new_logo.unlink(missing_ok=True)
        for path in new_gallery_paths:
            path.unlink(missing_ok=True)
        raise
    if (new_banner or remove_banner) and old_banner:
        remove_media_file(old_banner)
    if (new_logo or remove_logo) and old_logo:
        remove_media_file(old_logo)
    for fn in removed_gallery:
        remove_media_file(fn)
    return event_to_out(event)


@router.delete("/events/{event_id}", status_code=204)
def delete_event(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id)
    banner_name = event.banner
    logo_name = event.logo
    gallery_names = list(event.gallery_images or [])
    db.delete(event)
    db.commit()
    remove_media_file(banner_name)
    remove_media_file(logo_name)
    for fn in gallery_names:
        remove_media_file(fn)
    if logos.EVENT_MEDIA_DIR.is_dir():
        for extra in logos.EVENT_MEDIA_DIR.glob(f"ev{event_id}_*.png"):
            extra.unlink(missing_ok=True)
    if logos.REGISTRATION_FILES_DIR.is_dir():
        for extra in logos.REGISTRATION_FILES_DIR.glob(f"ev{event_id}_*"):
            extra.unlink(missing_ok=True)


@router.get("/events/{event_id}/gallery/{filename}")
def get_event_gallery_image(event_id: int, filename: str, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id)
    if filename not in (event.gallery_images or []):
        raise HTTPException(404, "Gallery image unavailable.")
    path = logos.EVENT_MEDIA_DIR / filename
    if not path.is_file():
        raise HTTPException(404, "Gallery image unavailable.")
    return FileResponse(path, media_type="image/png")


def serve_event_media(
    event_id: int,
    kind: Literal["banner", "logo"],
    org: Current,
    db: Database,
):
    event = require_owned_event(db, org.id, event_id)
    filename = event.banner if kind == "banner" else event.logo
    if not filename:
        raise HTTPException(404, f"Event {kind} unavailable.")
    path = logos.EVENT_MEDIA_DIR / filename
    if not path.is_file():
        raise HTTPException(404, f"Event {kind} unavailable.")
    return FileResponse(path, media_type="image/png")


@router.get("/events/{event_id}/banner")
def get_event_banner(event_id: int, org: Current, db: Database):
    return serve_event_media(event_id, "banner", org, db)


@router.get("/events/{event_id}/logo")
def get_event_logo(event_id: int, org: Current, db: Database):
    return serve_event_media(event_id, "logo", org, db)
