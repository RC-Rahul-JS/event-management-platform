import re
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select

from app import logos
from app.auth import Current
from app.events import EventOut, event_to_out, require_owned_event
from app.models import Event, EventLandingPage
from app.organizations import Database

router = APIRouter(prefix="/api", tags=["landing-pages"])

HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
SECTION_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")
SECTION_TYPES = (
    "about",
    "schedule",
    "speakers",
    "sponsors",
    "venue",
    "faq",
    "contact",
)


class ThemeSettings(BaseModel):
    primary_color: str = "#0F766E"
    background_color: str = "#F8FAFC"
    text_color: str = "#0F172A"
    font_family: Literal["sans", "serif", "mono"] = "sans"
    surface_style: Literal["clean", "tinted"] = "clean"

    @field_validator("primary_color", "background_color", "text_color")
    @classmethod
    def check_hex_color(cls, value: str) -> str:
        cleaned = value.strip()
        if not HEX_COLOR_RE.fullmatch(cleaned):
            raise ValueError("Use a 6-digit hex color such as #0F766E.")
        return cleaned.upper()


class SectionInput(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    type: Literal[
        "about", "schedule", "speakers", "sponsors", "venue", "faq", "contact"
    ]
    title: str = Field(min_length=1, max_length=160)
    content: str = Field(default="", max_length=4000)
    data: dict = Field(default_factory=dict)

    @field_validator("id")
    @classmethod
    def check_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not SECTION_ID_RE.fullmatch(cleaned):
            raise ValueError("Invalid section identifier.")
        return cleaned

    @field_validator("title")
    @classmethod
    def check_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Section title is required.")
        return cleaned


class LandingPagePayload(BaseModel):
    template: Literal["conference", "minimal", "classic", "modern"] = "conference"
    heading: str = Field(min_length=1, max_length=200)
    subheading: str = Field(default="", max_length=300)
    description: str = Field(min_length=1, max_length=5000)
    highlights: list[str] = Field(default_factory=list, max_length=12)
    banner: str | None = Field(default=None, max_length=64)
    theme_settings: ThemeSettings = Field(default_factory=ThemeSettings)
    sections: list[SectionInput] = Field(default_factory=list, max_length=20)

    @field_validator("heading", "description")
    @classmethod
    def require_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("This field is required.")
        return cleaned

    @field_validator("subheading")
    @classmethod
    def trim_subheading(cls, value: str) -> str:
        return value.strip()

    @field_validator("highlights")
    @classmethod
    def clean_highlights(cls, values: list[str]) -> list[str]:
        cleaned = [item.strip() for item in values if item and item.strip()]
        for item in cleaned:
            if len(item) > 160:
                raise ValueError("Each highlight must be 160 characters or fewer.")
        return cleaned


class LandingPageOut(BaseModel):
    event: EventOut
    saved: bool
    template: str
    heading: str
    subheading: str
    description: str
    highlights: list[str]
    banner: str | None
    theme_settings: ThemeSettings
    sections: list[dict]
    updated_at: datetime | None = None


def is_allowed_media(event: Event, filename: str | None) -> str | None:
    if filename is None:
        return None
    cleaned = filename.strip()
    if not cleaned:
        return None
    if cleaned == event.banner:
        return cleaned
    prefix = f"ev{event.id}_"
    if (
        re.fullmatch(rf"{re.escape(prefix)}[a-f0-9]{{32}}\.png", cleaned)
        and (logos.EVENT_MEDIA_DIR / cleaned).is_file()
    ):
        return cleaned
    raise HTTPException(422, "Referenced image could not be verified for this event.")


def clean_text(value: object, max_len: int) -> str:
    return str(value or "").strip()[:max_len]


def clean_item_id(value: object, fallback: str) -> str:
    raw = str(value or "").strip()
    return raw if SECTION_ID_RE.fullmatch(raw) else fallback


def normalize_section_data(
    event: Event, section_type: str, data: dict, section_id: str
) -> dict:
    if section_type == "about":
        return {"image": is_allowed_media(event, data.get("image"))}

    if section_type == "schedule":
        items = data.get("items") or []
        if not isinstance(items, list) or len(items) > 40:
            raise HTTPException(422, "Invalid schedule items list.")
        cleaned = []
        for idx, item in enumerate(items):
            if not isinstance(item, dict):
                raise HTTPException(422, "Invalid schedule item.")
            title = clean_text(item.get("title"), 160)
            time_val = clean_text(item.get("time"), 40)
            if not title or not time_val:
                raise HTTPException(
                    422, "Each schedule item needs a time and activity title."
                )
            cleaned.append(
                {
                    "id": clean_item_id(item.get("id"), f"{section_id}-{idx + 1}"),
                    "time": time_val,
                    "title": title,
                    "description": clean_text(item.get("description"), 500),
                }
            )
        return {"items": cleaned}

    if section_type == "speakers":
        items = data.get("items") or []
        if not isinstance(items, list) or len(items) > 30:
            raise HTTPException(422, "Invalid speakers list.")
        cleaned = []
        for idx, item in enumerate(items):
            if not isinstance(item, dict):
                raise HTTPException(422, "Invalid speaker entry.")
            name = clean_text(item.get("name"), 120)
            if not name:
                raise HTTPException(422, "Each speaker needs a name.")
            cleaned.append(
                {
                    "id": clean_item_id(item.get("id"), f"{section_id}-{idx + 1}"),
                    "name": name,
                    "designation": clean_text(item.get("designation"), 120),
                    "description": clean_text(item.get("description"), 500),
                    "photo": is_allowed_media(event, item.get("photo")),
                }
            )
        return {"items": cleaned}

    if section_type == "sponsors":
        items = data.get("items") or []
        if not isinstance(items, list) or len(items) > 30:
            raise HTTPException(422, "Invalid sponsors list.")
        cleaned = []
        for idx, item in enumerate(items):
            if not isinstance(item, dict):
                raise HTTPException(422, "Invalid sponsor entry.")
            name = clean_text(item.get("name"), 120)
            if not name:
                raise HTTPException(422, "Each sponsor needs a name.")
            cleaned.append(
                {
                    "id": clean_item_id(item.get("id"), f"{section_id}-{idx + 1}"),
                    "name": name,
                    "logo": is_allowed_media(event, item.get("logo")),
                }
            )
        return {"items": cleaned}

    if section_type == "venue":
        return {
            "venue_name": clean_text(data.get("venue_name"), 160),
            "address": clean_text(data.get("address"), 300),
            "location_details": clean_text(data.get("location_details"), 1000),
            "online_details": clean_text(data.get("online_details"), 500),
        }

    if section_type == "faq":
        items = data.get("items") or []
        if not isinstance(items, list) or len(items) > 30:
            raise HTTPException(422, "Invalid FAQ list.")
        cleaned = []
        for idx, item in enumerate(items):
            if not isinstance(item, dict):
                raise HTTPException(422, "Invalid FAQ entry.")
            question = clean_text(item.get("question"), 300)
            answer = clean_text(item.get("answer"), 1500)
            if not question or not answer:
                raise HTTPException(
                    422, "Each FAQ item needs both a question and an answer."
                )
            cleaned.append(
                {
                    "id": clean_item_id(item.get("id"), f"{section_id}-{idx + 1}"),
                    "question": question,
                    "answer": answer,
                }
            )
        return {"items": cleaned}

    # contact
    return {
        "organizer_name": clean_text(data.get("organizer_name"), 120),
        "contact_email": clean_text(data.get("contact_email"), 254),
        "contact_phone": clean_text(data.get("contact_phone"), 32),
        "additional_info": clean_text(data.get("additional_info"), 1000),
    }


def extract_owned_media_names(
    event_id: int, banner: str | None, sections: list[dict]
) -> set[str]:
    prefix = f"ev{event_id}_"
    names: set[str] = set()
    if banner and banner.startswith(prefix):
        names.add(banner)
    for sec in sections:
        data = sec.get("data") or {}
        img = data.get("image")
        if isinstance(img, str) and img.startswith(prefix):
            names.add(img)
        for item in data.get("items") or []:
            if not isinstance(item, dict):
                continue
            for key in ("photo", "logo"):
                val = item.get(key)
                if isinstance(val, str) and val.startswith(prefix):
                    names.add(val)
    return names


def build_default_landing_page(event: Event) -> LandingPageOut:
    mode_highlight = (
        "Live online session"
        if event.event_type == "online"
        else f"In-person at {event.venue or 'announced venue'}"
    )
    sections = [
        {
            "id": "about-default",
            "type": "about",
            "title": "About the Event",
            "content": event.description,
            "data": {"image": None},
        },
        {
            "id": "venue-default",
            "type": "venue",
            "title": "Venue Details",
            "content": "",
            "data": {
                "venue_name": event.venue
                or ("Online Session" if event.event_type == "online" else ""),
                "address": event.venue or "",
                "location_details": "",
                "online_details": event.online_event_url or "",
            },
        },
        {
            "id": "contact-default",
            "type": "contact",
            "title": "Contact Information",
            "content": "",
            "data": {
                "organizer_name": event.organizer_name,
                "contact_email": event.contact_email,
                "contact_phone": event.contact_phone,
                "additional_info": "",
            },
        },
    ]
    return LandingPageOut(
        event=event_to_out(event),
        saved=False,
        template="conference",
        heading=event.name,
        subheading=f"{event.category} · {event.event_date.isoformat()}",
        description=event.description,
        highlights=[f"{event.category} experience", mode_highlight],
        banner=event.banner,
        theme_settings=ThemeSettings(),
        sections=sections,
        updated_at=None,
    )


@router.get("/events/{event_id}/landing-page", response_model=LandingPageOut)
def get_landing_page(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id)
    page = db.scalar(
        select(EventLandingPage).where(EventLandingPage.event_id == event.id)
    )
    if not page:
        return build_default_landing_page(event)
    return LandingPageOut(
        event=event_to_out(event),
        saved=True,
        template=page.template,
        heading=page.heading,
        subheading=page.subheading,
        description=page.description,
        highlights=page.highlights,
        banner=page.banner,
        theme_settings=ThemeSettings(**page.theme_settings),
        sections=page.sections,
        updated_at=page.updated_at,
    )


@router.put("/events/{event_id}/landing-page", response_model=LandingPageOut)
def save_landing_page(
    event_id: int,
    body: LandingPagePayload,
    org: Current,
    db: Database,
):
    event = require_owned_event(db, org.id, event_id)
    seen_ids: set[str] = set()
    normalized_sections: list[dict] = []
    for sec in body.sections:
        if sec.id in seen_ids:
            raise HTTPException(422, "Each section must have a unique identifier.")
        seen_ids.add(sec.id)
        normalized_sections.append(
            {
                "id": sec.id,
                "type": sec.type,
                "title": sec.title,
                "content": sec.content.strip(),
                "data": normalize_section_data(event, sec.type, sec.data, sec.id),
            }
        )
    validated_banner = is_allowed_media(event, body.banner)

    page = db.scalar(
        select(EventLandingPage).where(EventLandingPage.event_id == event.id)
    )
    old_media: set[str] = set()
    if page:
        old_media = extract_owned_media_names(
            event.id, page.banner, page.sections or []
        )
        page.template = body.template
        page.heading = body.heading
        page.subheading = body.subheading
        page.description = body.description
        page.highlights = body.highlights
        page.banner = validated_banner
        page.theme_settings = body.theme_settings.model_dump()
        page.sections = normalized_sections
    else:
        page = EventLandingPage(
            event_id=event.id,
            template=body.template,
            heading=body.heading,
            subheading=body.subheading,
            description=body.description,
            highlights=body.highlights,
            banner=validated_banner,
            theme_settings=body.theme_settings.model_dump(),
            sections=normalized_sections,
        )
        db.add(page)
    db.commit()
    db.refresh(page)

    new_media = extract_owned_media_names(event.id, page.banner, page.sections or [])
    for stale in old_media - new_media:
        (logos.EVENT_MEDIA_DIR / stale).unlink(missing_ok=True)

    return LandingPageOut(
        event=event_to_out(event),
        saved=True,
        template=page.template,
        heading=page.heading,
        subheading=page.subheading,
        description=page.description,
        highlights=page.highlights,
        banner=page.banner,
        theme_settings=ThemeSettings(**page.theme_settings),
        sections=page.sections,
        updated_at=page.updated_at,
    )


@router.post("/events/{event_id}/landing-page/images", status_code=201)
def upload_landing_image(
    event_id: int,
    org: Current,
    db: Database,
    image: Annotated[UploadFile, File()],
    kind: Annotated[
        Literal["banner", "section", "speaker", "sponsor"], Form()
    ] = "section",
):
    event = require_owned_event(db, org.id, event_id)
    image_kind = "banner" if kind == "banner" else "logo"
    path = logos.save_event_image(image, image_kind, prefix=f"ev{event.id}_")
    return {
        "filename": path.name,
        "url": f"/api/events/{event.id}/landing-page/images/{path.name}",
    }


@router.get("/events/{event_id}/landing-page/images/{filename}")
def get_landing_image(
    event_id: int,
    filename: str,
    org: Current,
    db: Database,
):
    event = require_owned_event(db, org.id, event_id)
    if filename == event.banner:
        path = logos.EVENT_MEDIA_DIR / filename
        if path.is_file():
            return FileResponse(path, media_type="image/png")
    prefix = f"ev{event.id}_"
    if not re.fullmatch(rf"{re.escape(prefix)}[a-f0-9]{{32}}\.png", filename):
        raise HTTPException(404, "Image unavailable.")
    path = logos.EVENT_MEDIA_DIR / filename
    if not path.is_file():
        raise HTTPException(404, "Image unavailable.")
    return FileResponse(path, media_type="image/png")
