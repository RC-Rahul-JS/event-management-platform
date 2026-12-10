"""Provision disposable reviewer accounts on a local development database."""

from getpass import getpass
from uuid import uuid4

from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.db import get_engine
from app.logos import LOGO_DIR
from app.models import Admin, Organization
from app.organizations import hasher

ORG_EMAIL = "organizer.reviewer@example.com"
ADMIN_EMAIL = "admin.reviewer@example.com"


def create_accounts(db, org_password, admin_password, directory):
    if (
        min(len(org_password), len(admin_password)) < 10
        or max(len(org_password), len(admin_password)) > 128
    ):
        raise ValueError("Use 10 to 128 characters for each password.")
    if org_password == admin_password:
        raise ValueError("Choose separate organization and admin passwords.")
    if db.scalar(
        select(Organization.id).where(Organization.email == ORG_EMAIL)
    ) or db.scalar(select(Admin.id).where(Admin.email == ADMIN_EMAIL)):
        raise ValueError(
            "A reviewer account already exists. Existing accounts were left untouched."
        )
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{uuid4().hex}.png"
    try:
        Image.new("RGB", (64, 64), "#0F766E").save(path)
        db.add(
            Organization(
                name="Reviewer Studio",
                email=ORG_EMAIL,
                phone="2025550147",
                password_hash=hasher.hash(org_password),
                logo=path.name,
                description="Disposable local review organization.",
            )
        )
        db.add(
            Admin(
                name="Local reviewer",
                email=ADMIN_EMAIL,
                password_hash=hasher.hash(admin_password),
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        path.unlink(missing_ok=True)
        raise


def main():
    if Settings().db_host not in {"127.0.0.1", "localhost", "::1"}:
        raise SystemExit("Run only against a local development database.")
    try:
        with Session(get_engine()) as db:
            create_accounts(
                db,
                getpass("Choose organizer password (hidden): "),
                getpass("Choose admin password (hidden): "),
                LOGO_DIR,
            )
    except ValueError as exc:
        raise SystemExit(str(exc)) from None
    print(f"Organizer: {ORG_EMAIL} at /login")
    print(f"Admin: {ADMIN_EMAIL} at /admin/login")


if __name__ == "__main__":
    main()
