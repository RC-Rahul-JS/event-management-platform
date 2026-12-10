from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field, ValidationError
from sqlalchemy import func, select, update

from app.config import Settings
from app.db import get_engine
from app.models import Admin, Event, Organization, Registration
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


class AdminDashboardOut(BaseModel):
    total_organizations: int
    active_organizations: int
    total_events: int
    published_events: int
    taken_down_events: int
    total_registrations: int


class AdminOrganizationOut(BaseModel):
    id: int
    name: str
    email: str
    phone: str
    is_active: bool
    events_count: int


class AdminEventOut(BaseModel):
    id: int
    name: str
    slug: str
    organization_id: int
    organization_name: str
    organization_active: bool
    category: str
    event_date: str
    status: str
    moderated_by_admin: bool
    registrations_count: int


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


@router.get("/dashboard", response_model=AdminDashboardOut)
def admin_dashboard(_: CurrentAdmin, db: Database):
    total_orgs = db.scalar(select(func.count(Organization.id))) or 0
    active_orgs = (
        db.scalar(
            select(func.count(Organization.id)).where(Organization.is_active.is_(True))
        )
        or 0
    )
    total_events = db.scalar(select(func.count(Event.id))) or 0
    published_events = (
        db.scalar(
            select(func.count(Event.id)).where(
                Event.status == "published",
                Event.moderated_by_admin.is_(False),
            )
        )
        or 0
    )
    taken_down_events = (
        db.scalar(
            select(func.count(Event.id)).where(Event.moderated_by_admin.is_(True))
        )
        or 0
    )
    total_registrations = db.scalar(select(func.count(Registration.id))) or 0
    return AdminDashboardOut(
        total_organizations=int(total_orgs),
        active_organizations=int(active_orgs),
        total_events=int(total_events),
        published_events=int(published_events),
        taken_down_events=int(taken_down_events),
        total_registrations=int(total_registrations),
    )


@router.get("/organizations", response_model=list[AdminOrganizationOut])
def admin_list_organizations(_: CurrentAdmin, db: Database):
    orgs = db.scalars(select(Organization).order_by(Organization.id.desc())).all()
    counts = dict(
        db.execute(
            select(Event.organization_id, func.count(Event.id)).group_by(
                Event.organization_id
            )
        ).all()
    )
    return [
        AdminOrganizationOut(
            id=org.id,
            name=org.name,
            email=org.email,
            phone=org.phone,
            is_active=bool(org.is_active),
            events_count=int(counts.get(org.id, 0)),
        )
        for org in orgs
    ]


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
    event_count = (
        db.scalar(select(func.count(Event.id)).where(Event.organization_id == org.id))
        or 0
    )
    return AdminOrganizationOut(
        id=org.id,
        name=org.name,
        email=org.email,
        phone=org.phone,
        is_active=bool(org.is_active),
        events_count=int(event_count),
    )


@router.post("/organizations/{org_id}/activate", response_model=AdminOrganizationOut)
def activate_organization(org_id: int, _: CurrentAdmin, db: Database):
    return _set_org_active(org_id, True, db)


@router.post("/organizations/{org_id}/deactivate", response_model=AdminOrganizationOut)
def deactivate_organization(org_id: int, _: CurrentAdmin, db: Database):
    return _set_org_active(org_id, False, db)


@router.get("/events", response_model=list[AdminEventOut])
def admin_list_events(_: CurrentAdmin, db: Database):
    rows = db.execute(
        select(Event, Organization.name, Organization.is_active)
        .join(Organization, Event.organization_id == Organization.id)
        .order_by(Event.id.desc())
    ).all()
    reg_counts = dict(
        db.execute(
            select(Registration.event_id, func.count(Registration.id)).group_by(
                Registration.event_id
            )
        ).all()
    )
    return [
        AdminEventOut(
            id=ev.id,
            name=ev.name,
            slug=ev.slug,
            organization_id=ev.organization_id,
            organization_name=org_name,
            organization_active=bool(org_active),
            category=ev.category,
            event_date=ev.event_date.isoformat(),
            status=ev.status,
            moderated_by_admin=bool(ev.moderated_by_admin),
            registrations_count=int(reg_counts.get(ev.id, 0)),
        )
        for ev, org_name, org_active in rows
    ]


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
    reg_count = (
        db.scalar(
            select(func.count(Registration.id)).where(Registration.event_id == ev.id)
        )
        or 0
    )
    return AdminEventOut(
        id=ev.id,
        name=ev.name,
        slug=ev.slug,
        organization_id=ev.organization_id,
        organization_name=org.name if org else "Unknown",
        organization_active=bool(org.is_active) if org else False,
        category=ev.category,
        event_date=ev.event_date.isoformat(),
        status=ev.status,
        moderated_by_admin=bool(ev.moderated_by_admin),
        registrations_count=int(reg_count),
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
    reg_count = (
        db.scalar(
            select(func.count(Registration.id)).where(Registration.event_id == ev.id)
        )
        or 0
    )
    return AdminEventOut(
        id=ev.id,
        name=ev.name,
        slug=ev.slug,
        organization_id=ev.organization_id,
        organization_name=org.name if org else "Unknown",
        organization_active=bool(org.is_active) if org else False,
        category=ev.category,
        event_date=ev.event_date.isoformat(),
        status=ev.status,
        moderated_by_admin=bool(ev.moderated_by_admin),
        registrations_count=int(reg_count),
    )
