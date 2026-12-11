from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

import jwt
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, EmailStr, Field, ValidationError
from sqlalchemy import func, or_, select, update

from app import logos
from app.config import Settings
from app.db import get_engine
from app.models import Admin, Event, Organization, Registration, TicketCategory
from app.organizations import Database, hasher

router = APIRouter(prefix="/api/admin", tags=["admin"])
ADMIN_COOKIE = "eventflow_admin_session"
ADMIN_LIFETIME = timedelta(hours=8)
DUMMY_ADMIN_HASH = hasher.hash("unusable admin dummy hash for timing")


class AdminLoginPayload(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class AdminProfileOut(BaseModel):
    id: int
    name: str
    email: str


class AdminOrganizationOut(BaseModel):
    id: int
    name: str
    email: str
    phone: str
    has_logo: bool = False
    is_active: bool
    events_count: int
    published_events_count: int = 0
    registrations_count: int = 0


class AdminOrgEventSummaryOut(BaseModel):
    id: int
    name: str
    slug: str
    category: str
    event_date: str
    status: str
    moderated_by_admin: bool
    registrations_count: int


class AdminOrganizationDetailOut(AdminOrganizationOut):
    description: str
    events: list[AdminOrgEventSummaryOut]


class AdminEventOut(BaseModel):
    id: int
    name: str
    slug: str
    organization_id: int
    organization_name: str
    organization_active: bool
    category: str
    event_date: str
    start_time: str = ""
    end_time: str = ""
    event_type: str = "offline"
    venue: str | None = None
    has_banner: bool = False
    has_logo: bool = False
    status: str
    moderated_by_admin: bool
    public_available: bool = False
    public_path: str = ""
    registrations_count: int


class AdminEventCategoryOut(BaseModel):
    id: int
    name: str
    capacity: int
    registered_count: int


class AdminEventDetailOut(AdminEventOut):
    description: str
    online_event_url: str | None = None
    promo_video_url: str | None = None
    organizer_name: str
    contact_email: str
    contact_phone: str
    max_registrations: int | None = None
    registration_closed: bool
    created_at: datetime
    categories: list[AdminEventCategoryOut]


class AdminDashboardOut(BaseModel):
    total_organizations: int
    active_organizations: int
    inactive_organizations: int = 0
    total_events: int
    published_events: int
    draft_events: int = 0
    closed_events: int = 0
    cancelled_events: int = 0
    taken_down_events: int
    total_registrations: int
    recent_organizations: list[AdminOrganizationOut] = []
    recent_events: list[AdminEventOut] = []


def current_admin(request: Request, db: Database) -> Admin:
    invalid = HTTPException(401, "Administrator sign in required.")
    token = request.cookies.get(ADMIN_COOKIE)
    if not token:
        raise invalid
    try:
        claims = jwt.decode(
            token,
            Settings().jwt_secret.get_secret_value(),
            algorithms=["HS256"],
            issuer="eventflow",
            options={"require": ["exp", "iat", "sub", "ver", "role"]},
        )
        if claims.get("role") != "admin":
            raise invalid
        admin = db.get(Admin, int(claims["sub"]))
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise invalid from None
    if not admin or admin.session_version != claims["ver"]:
        raise invalid
    return admin


CurrentAdmin = Annotated[Admin, Depends(current_admin)]


def create_or_update_admin(db, *, name: str, email: str, password: str) -> Admin:
    clean_email = email.strip().lower()
    clean_name = name.strip() or "Platform Admin"
    if len(password) < 10:
        raise ValueError("Administrator password must be at least 10 characters.")
    password_hash = hasher.hash(password)
    existing = db.scalar(select(Admin).where(Admin.email == clean_email))
    if existing:
        existing.name = clean_name
        existing.password_hash = password_hash
        existing.session_version += 1
        db.commit()
        db.refresh(existing)
        return existing
    admin = Admin(name=clean_name, email=clean_email, password_hash=password_hash)
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def seed_admin_from_env() -> None:
    """Optionally bootstrap an admin account when ADMIN_EMAIL and ADMIN_PASSWORD are set."""
    try:
        settings = Settings()
    except ValidationError:
        return
    email = settings.admin_email.strip().lower()
    password = settings.admin_password.get_secret_value()
    if not email or len(password) < 10:
        return
    from sqlalchemy.orm import Session

    with Session(get_engine()) as db:
        existing = db.scalar(select(Admin).where(Admin.email == email))
        if not existing:
            create_or_update_admin(
                db, name=settings.admin_name, email=email, password=password
            )


@router.post("/login", response_model=AdminProfileOut)
def admin_login(body: AdminLoginPayload, response: Response, db: Database):
    admin = db.scalar(select(Admin).where(Admin.email == body.email.lower()))
    try:
        hasher.verify(admin.password_hash if admin else DUMMY_ADMIN_HASH, body.password)
    except VerifyMismatchError:
        raise HTTPException(401, "Incorrect administrator email or password.") from None
    if not admin:
        raise HTTPException(401, "Incorrect administrator email or password.")

    cfg = Settings()
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "sub": str(admin.id),
            "ver": admin.session_version,
            "role": "admin",
            "iat": now,
            "exp": now + ADMIN_LIFETIME,
            "iss": "eventflow",
        },
        cfg.jwt_secret.get_secret_value(),
        algorithm="HS256",
    )
    response.set_cookie(
        ADMIN_COOKIE,
        token,
        max_age=int(ADMIN_LIFETIME.total_seconds()),
        path="/api",
        httponly=True,
        secure=cfg.cookie_secure,
        samesite="strict",
    )
    return AdminProfileOut(id=admin.id, name=admin.name, email=admin.email)


@router.get("/me", response_model=AdminProfileOut)
def admin_me(admin: CurrentAdmin):
    return AdminProfileOut(id=admin.id, name=admin.name, email=admin.email)


@router.post("/logout", status_code=204)
def admin_logout(admin: CurrentAdmin, db: Database):
    db.execute(
        update(Admin)
        .where(Admin.id == admin.id)
        .values(session_version=Admin.session_version + 1)
    )
    db.commit()
    response = Response(status_code=204)
    response.delete_cookie(
        ADMIN_COOKIE,
        path="/api",
        httponly=True,
        secure=Settings().cookie_secure,
        samesite="strict",
    )
    return response


def _org_stats_maps(
    db: Database,
) -> tuple[dict[int, int], dict[int, int], dict[int, int]]:
    total_events = {
        int(oid): int(cnt)
        for oid, cnt in db.execute(
            select(Event.organization_id, func.count(Event.id)).group_by(
                Event.organization_id
            )
        ).all()
    }
    pub_events = {
        int(oid): int(cnt)
        for oid, cnt in db.execute(
            select(Event.organization_id, func.count(Event.id))
            .where(Event.status == "published", Event.moderated_by_admin.is_(False))
            .group_by(Event.organization_id)
        ).all()
    }
    reg_counts = {
        int(oid): int(cnt)
        for oid, cnt in db.execute(
            select(Event.organization_id, func.count(Registration.id))
            .join(Registration, Registration.event_id == Event.id)
            .group_by(Event.organization_id)
        ).all()
    }
    return total_events, pub_events, reg_counts


def _org_to_out(
    org: Organization,
    events_count: int,
    published_events_count: int,
    registrations_count: int,
) -> AdminOrganizationOut:
    return AdminOrganizationOut(
        id=org.id,
        name=org.name,
        email=org.email,
        phone=org.phone,
        has_logo=bool(org.logo),
        is_active=bool(org.is_active),
        events_count=events_count,
        published_events_count=published_events_count,
        registrations_count=registrations_count,
    )


def _event_to_admin_out(
    ev: Event, org_name: str, org_active: bool, reg_count: int
) -> AdminEventOut:
    mod = bool(ev.moderated_by_admin)
    pub_ok = ev.status == "published" and not mod and bool(org_active)
    return AdminEventOut(
        id=ev.id,
        name=ev.name,
        slug=ev.slug,
        organization_id=ev.organization_id,
        organization_name=org_name,
        organization_active=bool(org_active),
        category=ev.category,
        event_date=ev.event_date.isoformat(),
        start_time=ev.start_time.isoformat()[:5] if ev.start_time else "",
        end_time=ev.end_time.isoformat()[:5] if ev.end_time else "",
        event_type=ev.event_type,
        venue=ev.venue,
        has_banner=bool(ev.banner),
        has_logo=bool(ev.logo),
        status=ev.status,
        moderated_by_admin=mod,
        public_available=pub_ok,
        public_path=f"/event/{ev.slug}",
        registrations_count=reg_count,
    )


@router.get("/dashboard", response_model=AdminDashboardOut)
def admin_dashboard(_: CurrentAdmin, db: Database):
    total_orgs = int(db.scalar(select(func.count(Organization.id))) or 0)
    active_orgs = int(
        db.scalar(
            select(func.count(Organization.id)).where(Organization.is_active.is_(True))
        )
        or 0
    )
    inactive_orgs = max(0, total_orgs - active_orgs)

    total_events = int(db.scalar(select(func.count(Event.id))) or 0)
    published_events = int(
        db.scalar(
            select(func.count(Event.id)).where(
                Event.status == "published",
                Event.moderated_by_admin.is_(False),
            )
        )
        or 0
    )
    draft_events = int(
        db.scalar(
            select(func.count(Event.id)).where(
                Event.status == "draft",
                Event.moderated_by_admin.is_(False),
            )
        )
        or 0
    )
    closed_events = int(
        db.scalar(
            select(func.count(Event.id)).where(
                Event.status == "closed",
                Event.moderated_by_admin.is_(False),
            )
        )
        or 0
    )
    cancelled_events = int(
        db.scalar(
            select(func.count(Event.id)).where(
                Event.status == "cancelled",
                Event.moderated_by_admin.is_(False),
            )
        )
        or 0
    )
    taken_down_events = int(
        db.scalar(
            select(func.count(Event.id)).where(Event.moderated_by_admin.is_(True))
        )
        or 0
    )
    total_registrations = int(db.scalar(select(func.count(Registration.id))) or 0)

    org_ev_counts, org_pub_counts, org_reg_counts = _org_stats_maps(db)
    recent_org_rows = db.scalars(
        select(Organization).order_by(Organization.id.desc()).limit(5)
    ).all()
    recent_orgs = [
        _org_to_out(
            org,
            org_ev_counts.get(org.id, 0),
            org_pub_counts.get(org.id, 0),
            org_reg_counts.get(org.id, 0),
        )
        for org in recent_org_rows
    ]

    recent_ev_rows = db.execute(
        select(Event, Organization.name, Organization.is_active)
        .join(Organization, Event.organization_id == Organization.id)
        .order_by(Event.id.desc())
        .limit(5)
    ).all()
    ev_reg_counts = {
        int(eid): int(cnt)
        for eid, cnt in db.execute(
            select(Registration.event_id, func.count(Registration.id)).group_by(
                Registration.event_id
            )
        ).all()
    }
    recent_events = [
        _event_to_admin_out(ev, org_name, bool(org_active), ev_reg_counts.get(ev.id, 0))
        for ev, org_name, org_active in recent_ev_rows
    ]

    return AdminDashboardOut(
        total_organizations=total_orgs,
        active_organizations=active_orgs,
        inactive_organizations=inactive_orgs,
        total_events=total_events,
        published_events=published_events,
        draft_events=draft_events,
        closed_events=closed_events,
        cancelled_events=cancelled_events,
        taken_down_events=taken_down_events,
        total_registrations=total_registrations,
        recent_organizations=recent_orgs,
        recent_events=recent_events,
    )


@router.get("/organizations", response_model=list[AdminOrganizationOut])
def admin_list_organizations(
    _: CurrentAdmin,
    db: Database,
    search: Annotated[str, Query(max_length=120)] = "",
    status: Annotated[Literal["all", "active", "inactive"], Query()] = "all",
):
    query = select(Organization).order_by(Organization.id.desc())
    cleaned = search.strip().lower()
    if cleaned:
        pattern = f"%{cleaned}%"
        query = query.where(
            or_(
                func.lower(Organization.name).like(pattern),
                func.lower(Organization.email).like(pattern),
            )
        )
    if status == "active":
        query = query.where(Organization.is_active.is_(True))
    elif status == "inactive":
        query = query.where(Organization.is_active.is_(False))

    orgs = db.scalars(query).all()
    ev_counts, pub_counts, reg_counts = _org_stats_maps(db)
    return [
        _org_to_out(
            org,
            ev_counts.get(org.id, 0),
            pub_counts.get(org.id, 0),
            reg_counts.get(org.id, 0),
        )
        for org in orgs
    ]


@router.get("/organizations/{org_id}", response_model=AdminOrganizationDetailOut)
def admin_organization_detail(org_id: int, _: CurrentAdmin, db: Database):
    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(404, "Organization not found.")
    ev_rows = db.scalars(
        select(Event).where(Event.organization_id == org.id).order_by(Event.id.desc())
    ).all()
    ev_reg_counts = {
        int(eid): int(cnt)
        for eid, cnt in db.execute(
            select(Registration.event_id, func.count(Registration.id))
            .join(Event, Registration.event_id == Event.id)
            .where(Event.organization_id == org.id)
            .group_by(Registration.event_id)
        ).all()
    }
    pub_count = sum(
        1 for ev in ev_rows if ev.status == "published" and not ev.moderated_by_admin
    )
    reg_total = sum(ev_reg_counts.get(ev.id, 0) for ev in ev_rows)
    return AdminOrganizationDetailOut(
        id=org.id,
        name=org.name,
        email=org.email,
        phone=org.phone,
        description=org.description,
        has_logo=bool(org.logo),
        is_active=bool(org.is_active),
        events_count=len(ev_rows),
        published_events_count=pub_count,
        registrations_count=reg_total,
        events=[
            AdminOrgEventSummaryOut(
                id=ev.id,
                name=ev.name,
                slug=ev.slug,
                category=ev.category,
                event_date=ev.event_date.isoformat(),
                status=ev.status,
                moderated_by_admin=bool(ev.moderated_by_admin),
                registrations_count=ev_reg_counts.get(ev.id, 0),
            )
            for ev in ev_rows
        ],
    )


@router.get("/organizations/{org_id}/logo")
def admin_organization_logo(org_id: int, _: CurrentAdmin, db: Database):
    org = db.get(Organization, org_id)
    if not org or not org.logo:
        raise HTTPException(404, "Logo unavailable.")
    path = logos.LOGO_DIR / org.logo
    if not path.is_file():
        raise HTTPException(404, "Logo unavailable.")
    return FileResponse(path, media_type="image/png")


def _set_org_active(org_id: int, active: bool, db: Database) -> AdminOrganizationOut:
    org = db.scalar(
        select(Organization).where(Organization.id == org_id).with_for_update()
    )
    if not org:
        raise HTTPException(404, "Organization not found.")
    org.is_active = active
    if not active:
        # Invalidate previously issued organizer sessions immediately.
        org.session_version += 1
    db.commit()
    db.refresh(org)
    ev_counts, pub_counts, reg_counts = _org_stats_maps(db)
    return _org_to_out(
        org,
        ev_counts.get(org.id, 0),
        pub_counts.get(org.id, 0),
        reg_counts.get(org.id, 0),
    )


@router.post("/organizations/{org_id}/activate", response_model=AdminOrganizationOut)
def activate_organization(org_id: int, _: CurrentAdmin, db: Database):
    return _set_org_active(org_id, True, db)


@router.post("/organizations/{org_id}/deactivate", response_model=AdminOrganizationOut)
def deactivate_organization(org_id: int, _: CurrentAdmin, db: Database):
    return _set_org_active(org_id, False, db)


@router.get("/events", response_model=list[AdminEventOut])
def admin_list_events(
    _: CurrentAdmin,
    db: Database,
    search: Annotated[str, Query(max_length=120)] = "",
    status: Annotated[
        Literal["all", "draft", "published", "closed", "cancelled", "taken_down"],
        Query(),
    ] = "all",
    moderation: Annotated[Literal["all", "normal", "taken_down"], Query()] = "all",
):
    query = (
        select(Event, Organization.name, Organization.is_active)
        .join(Organization, Event.organization_id == Organization.id)
        .order_by(Event.id.desc())
    )
    cleaned = search.strip().lower()
    if cleaned:
        pattern = f"%{cleaned}%"
        query = query.where(
            or_(
                func.lower(Event.name).like(pattern),
                func.lower(Event.category).like(pattern),
                func.lower(Organization.name).like(pattern),
            )
        )
    if status != "all":
        query = query.where(Event.status == status)
    if moderation == "taken_down":
        query = query.where(Event.moderated_by_admin.is_(True))
    elif moderation == "normal":
        query = query.where(Event.moderated_by_admin.is_(False))

    rows = db.execute(query).all()
    reg_counts = dict(
        db.execute(
            select(Registration.event_id, func.count(Registration.id)).group_by(
                Registration.event_id
            )
        ).all()
    )
    return [
        _event_to_admin_out(
            ev, org_name, bool(org_active), int(reg_counts.get(ev.id, 0))
        )
        for ev, org_name, org_active in rows
    ]


@router.get("/events/{event_id}", response_model=AdminEventDetailOut)
def admin_event_detail(event_id: int, _: CurrentAdmin, db: Database):
    row = db.execute(
        select(Event, Organization.name, Organization.is_active)
        .join(Organization, Event.organization_id == Organization.id)
        .where(Event.id == event_id)
    ).first()
    if not row:
        raise HTTPException(404, "Event not found.")
    ev, org_name, org_active = row
    cat_counts = {
        int(cid): int(cnt)
        for cid, cnt in db.execute(
            select(Registration.ticket_category_id, func.count(Registration.id))
            .where(Registration.event_id == ev.id)
            .group_by(Registration.ticket_category_id)
        ).all()
    }
    categories = db.scalars(
        select(TicketCategory)
        .where(TicketCategory.event_id == ev.id)
        .order_by(TicketCategory.id.asc())
    ).all()
    reg_total = sum(cat_counts.values())
    base = _event_to_admin_out(ev, org_name, bool(org_active), reg_total)
    return AdminEventDetailOut(
        **base.model_dump(),
        description=ev.description,
        online_event_url=ev.online_event_url,
        promo_video_url=ev.promo_video_url,
        organizer_name=ev.organizer_name,
        contact_email=ev.contact_email,
        contact_phone=ev.contact_phone,
        max_registrations=ev.max_registrations,
        registration_closed=bool(ev.registration_closed),
        created_at=ev.created_at,
        categories=[
            AdminEventCategoryOut(
                id=c.id,
                name=c.name,
                capacity=c.capacity,
                registered_count=cat_counts.get(c.id, 0),
            )
            for c in categories
        ],
    )


@router.get("/events/{event_id}/media/{kind}")
def admin_event_media(
    event_id: int, kind: Literal["banner", "logo"], _: CurrentAdmin, db: Database
):
    ev = db.get(Event, event_id)
    if not ev:
        raise HTTPException(404, "Event not found.")
    filename = ev.banner if kind == "banner" else ev.logo
    if not filename:
        raise HTTPException(404, "Media unavailable.")
    path = logos.EVENT_MEDIA_DIR / filename
    if not path.is_file():
        raise HTTPException(404, "Media unavailable.")
    return FileResponse(path, media_type="image/png")


@router.post("/events/{event_id}/takedown", response_model=AdminEventOut)
def admin_takedown_event(event_id: int, _: CurrentAdmin, db: Database):
    ev = db.scalar(select(Event).where(Event.id == event_id).with_for_update())
    if not ev:
        raise HTTPException(404, "Event not found.")
    ev.status = "taken_down"
    ev.registration_closed = True
    ev.moderated_by_admin = True
    db.commit()
    db.refresh(ev)
    org = db.get(Organization, ev.organization_id)
    reg_count = int(
        db.scalar(
            select(func.count(Registration.id)).where(Registration.event_id == ev.id)
        )
        or 0
    )
    return _event_to_admin_out(
        ev,
        org.name if org else "Unknown",
        bool(org.is_active) if org else False,
        reg_count,
    )


@router.post("/events/{event_id}/restore", response_model=AdminEventOut)
def admin_restore_event(event_id: int, _: CurrentAdmin, db: Database):
    ev = db.scalar(select(Event).where(Event.id == event_id).with_for_update())
    if not ev:
        raise HTTPException(404, "Event not found.")
    ev.moderated_by_admin = False
    if ev.status == "taken_down":
        ev.status = "draft"
    db.commit()
    db.refresh(ev)
    org = db.get(Organization, ev.organization_id)
    reg_count = int(
        db.scalar(
            select(func.count(Registration.id)).where(Registration.event_id == ev.id)
        )
        or 0
    )
    return _event_to_admin_out(
        ev,
        org.name if org else "Unknown",
        bool(org.is_active) if org else False,
        reg_count,
    )
