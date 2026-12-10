from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select, update

from app import logos
from app.config import Settings
from app.models import Organization
from app.organizations import Database, Profile, hasher

router = APIRouter(prefix="/api", tags=["session"])
COOKIE = "eventflow_session"
LIFETIME = timedelta(hours=8)
# Perform equivalent password work when the supplied account does not exist.
DUMMY_HASH = hasher.hash("unusable dummy hash for timing")


class Login(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


def current_org(request: Request, db: Database) -> Organization:
    invalid = HTTPException(401, "Please sign in.")
    token = request.cookies.get(COOKIE)
    if not token:
        raise invalid
    try:
        claims = jwt.decode(
            token,
            Settings().jwt_secret.get_secret_value(),
            algorithms=["HS256"],
            issuer="eventflow",
            options={"require": ["exp", "iat", "sub", "ver"]},
        )
        if claims.get("role") == "admin":
            raise invalid
        org = db.get(Organization, int(claims["sub"]))
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise invalid from None
    if not org or not org.is_active or org.session_version != claims["ver"]:
        raise invalid
    return org


Current = Annotated[Organization, Depends(current_org)]


def require_owner(org: Current, organization_id: int):
    if org.id != organization_id:
        raise HTTPException(404, "Organization not found.")
    return org


@router.post("/auth/login", response_model=Profile)
def login(body: Login, response: Response, db: Database):
    org = db.scalar(
        select(Organization).where(Organization.email == body.email.lower())
    )
    try:
        hasher.verify(org.password_hash if org else DUMMY_HASH, body.password)
    except VerifyMismatchError:
        raise HTTPException(401, "Incorrect email or password.") from None
    if not org:
        raise HTTPException(401, "Incorrect email or password.")
    if not org.is_active:
        raise HTTPException(
            403,
            "This organization account has been deactivated by an administrator.",
        )
    cfg = Settings()
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "sub": str(org.id),
            "ver": org.session_version,
            "iat": now,
            "exp": now + LIFETIME,
            "iss": "eventflow",
        },
        cfg.jwt_secret.get_secret_value(),
        algorithm="HS256",
    )
    response.set_cookie(
        COOKIE,
        token,
        max_age=int(LIFETIME.total_seconds()),
        path="/api",
        httponly=True,
        secure=cfg.cookie_secure,
        samesite="strict",
    )
    return org


@router.get("/auth/me", response_model=Profile)
def me(org: Current):
    return org


@router.post("/auth/logout", status_code=204)
def logout(org: Current, db: Database):
    db.execute(
        update(Organization)
        .where(Organization.id == org.id)
        .values(session_version=Organization.session_version + 1)
    )
    db.commit()
    response = Response(status_code=204)
    response.delete_cookie(
        COOKIE,
        path="/api",
        httponly=True,
        secure=Settings().cookie_secure,
        samesite="strict",
    )
    return response


@router.get("/organizations/{organization_id}/logo")
def logo(org: Annotated[Organization, Depends(require_owner)]):
    path = logos.LOGO_DIR / org.logo
    if not path.is_file():
        raise HTTPException(404, "Logo unavailable.")
    return FileResponse(path, media_type="image/png")
