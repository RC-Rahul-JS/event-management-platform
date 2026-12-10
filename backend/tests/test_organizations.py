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
    monkeypatch.setenv("JWT_SECRET", secrets.token_urlsafe(48))
    monkeypatch.setenv("COOKIE_SECURE", "true")
    monkeypatch.setenv("DB_PASSWORD", "unused")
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


def test_session_and_ownership(workspace):
    client, _ = workspace
    fields = form()
    org = register(client, fields).json()
    other = register(client, dict(fields, email="another@example.com")).json()
    assert client.get("/api/auth/me").status_code == 401
    credentials = {k: fields[k] for k in ("email", "password")}
    assert (
        client.post(
            "/api/auth/login", json=dict(credentials, password="wrong")
        ).status_code
        == 401
    )
    login = client.post("/api/auth/login", json=credentials)
    assert login.status_code == 200
    cookie = login.headers["set-cookie"].lower()
    assert all(
        flag in cookie
        for flag in ("httponly", "secure", "samesite=strict", "path=/api")
    )
    token = client.cookies.get("eventflow_session")
    assert client.get("/api/auth/me").json()["id"] == org["id"]
    assert client.get(f"/api/organizations/{org['id']}/logo").status_code == 200
    assert client.get(f"/api/organizations/{other['id']}/logo").status_code == 404
    assert (
        client.post("/api/auth/logout", headers={"X-EventFlow-Request": ""}).status_code
        == 403
    )
    assert client.post("/api/auth/logout").status_code == 204
    client.cookies.set("eventflow_session", token)
    assert client.get("/api/auth/me").status_code == 401


def test_invalid_session_cookie(workspace):
    client, _ = workspace
    client.cookies.set("eventflow_session", secrets.token_urlsafe(40))
    assert client.get("/api/auth/me").status_code == 401


def test_registration_requires_csrf_header(workspace):
    client, _ = workspace
    client.headers.pop("X-EventFlow-Request")
    assert register(client, form()).status_code == 403


def test_large_logo_is_rejected(workspace):
    client, _ = workspace
    assert register(client, form(), bytes(logos.MAX_BYTES + 1)).status_code == 413
    assert not logos.LOGO_DIR.exists()
