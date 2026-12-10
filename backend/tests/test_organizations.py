import secrets
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app import logos
from app.main import app
from app.models import Base, Organization
from app.organizations import get_session, hasher


@pytest.fixture
def workspace(tmp_path, monkeypatch):
    engine = create_engine("sqlite:///" + (tmp_path / "test.db").as_posix())
    Base.metadata.create_all(engine)

    def session():
        with Session(engine) as db:
            yield db

    monkeypatch.setattr(logos, "LOGO_DIR", tmp_path / "logos")
    app.dependency_overrides[get_session] = session
    try:
        with TestClient(
            app, base_url="https://testserver", headers={"X-EventFlow-Request": "1"}
        ) as client:
            yield client, engine
    finally:
        app.dependency_overrides.pop(get_session)
        engine.dispose()


def form():
    return {
        "name": "Test Society",
        "email": "Society@example.com",
        "phone": "+1 555 123 4567",
        "description": "Student organizers",
        "password": secrets.token_urlsafe(18),
    }


def register(client, fields, image=None):
    if image is None:
        buf = BytesIO()
        Image.new("RGB", (4, 4)).save(buf, "PNG")
        image = buf.getvalue()
    return client.post(
        "/api/auth/register",
        data=fields,
        files={"logo": ("logo.png", image, "image/png")},
    )


def test_registration(workspace):
    client, engine = workspace
    fields = form()
    r = register(client, fields)
    assert r.status_code == 201 and "password_hash" not in r.json()
    with Session(engine) as db:
        org = db.scalar(select(Organization))
        assert org.email == fields["email"].lower()
        assert hasher.verify(org.password_hash, fields["password"])
        assert org.password_hash != fields["password"]
        with Image.open(logos.LOGO_DIR / org.logo) as image:
            assert image.format == "PNG"
    assert (
        register(client, dict(fields, email=fields["email"].lower())).status_code == 409
    )
    assert len(list(logos.LOGO_DIR.iterdir())) == 1


def test_invalid_registration(workspace):
    client, _ = workspace
    assert register(client, form(), b"not an image").status_code == 422
    assert register(client, dict(form(), phone="invalid")).status_code == 422
    assert register(client, dict(form(), email="invalid")).status_code == 422
    assert register(client, dict(form(), password="short")).status_code == 422
