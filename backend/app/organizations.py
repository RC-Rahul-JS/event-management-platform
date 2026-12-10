import re
from typing import Annotated

from argon2 import PasswordHasher
from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile
from pydantic import BaseModel, ConfigDict, EmailStr
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_engine
from app.logos import save_logo
from app.models import Organization

router = APIRouter(prefix="/api/auth", tags=["organizations"])
hasher = PasswordHasher()


def get_session():
    with Session(get_engine()) as session:
        yield session


Database = Annotated[Session, Depends(get_session)]


class Profile(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str
    phone: str
    description: str
    logo: str


@router.post("/register", response_model=Profile, status_code=201)
def register(
    db: Database,
    name: Annotated[str, Form(max_length=120)],
    email: Annotated[EmailStr, Form(max_length=254)],
    phone: Annotated[str, Form(max_length=32)],
    password: Annotated[str, Form(min_length=10, max_length=128)],
    description: Annotated[str, Form(max_length=2000)],
    logo: UploadFile,
):
    email = email.lower()
    name, phone, description = name.strip(), phone.strip(), description.strip()
    if not name or not description:
        raise HTTPException(422, "Organization name and description are required.")
    if (
        not re.fullmatch(r"\+?[0-9() .-]+", phone)
        or not 7 <= sum(c.isdigit() for c in phone) <= 15
    ):
        raise HTTPException(422, "Enter a phone number with 7 to 15 digits.")
    if db.scalar(select(Organization.id).where(Organization.email == email)):
        raise HTTPException(409, "This email is already registered.")
    password_hash = hasher.hash(password)
    path = save_logo(logo)
    org = Organization(
        name=name,
        email=email,
        phone=phone,
        description=description,
        logo=path.name,
        password_hash=password_hash,
    )
    try:
        db.add(org)
        db.commit()
    except Exception as exc:
        db.rollback()
        path.unlink(missing_ok=True)
        if isinstance(exc, IntegrityError) and db.scalar(
            select(Organization.id).where(Organization.email == email)
        ):
            raise HTTPException(409, "This email is already registered.") from exc
        raise
    return org
