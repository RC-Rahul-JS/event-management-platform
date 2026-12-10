import secrets
from datetime import date, timedelta
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, update
from sqlalchemy.orm import Session

from app import logos
from app.main import app
from app.models import Base, Event
from app.organizations import get_session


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
    monkeypatch.setattr(logos, "EVENT_MEDIA_DIR", tmp_path / "events")
    app.dependency_overrides[get_session] = session
    try:
        with TestClient(
            app, base_url="https://testserver", headers={"X-EventFlow-Request": "1"}
        ) as client:
            yield client, engine
    finally:
        app.dependency_overrides.pop(get_session)
        engine.dispose()


def png_bytes(color=(15, 118, 110)):
    buf = BytesIO()
    Image.new("RGB", (8, 8), color).save(buf, "PNG")
    return buf.getvalue()


def register_and_login(client, email):
    password = secrets.token_urlsafe(18)
    reg = client.post(
        "/api/auth/register",
        data={
            "name": f"Org {email.split('@')[0]}",
            "email": email,
            "phone": "+91 98765 43210",
            "description": "Event organizer",
            "password": password,
        },
        files={"logo": ("logo.png", png_bytes(), "image/png")},
    )
    assert reg.status_code == 201
    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200
    return reg.json()


def event_payload(**overrides):
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    data = {
        "name": "Cloud Summit",
        "description": "Annual engineering conference",
        "category": "Conference",
        "event_date": tomorrow,
        "start_time": "10:00",
        "end_time": "17:00",
        "event_type": "offline",
        "venue": "Main Auditorium, Bengaluru",
        "online_event_url": "",
        "organizer_name": "Tech Team",
        "contact_email": "Contact@Example.com",
        "contact_phone": "+91 98765 00001",
    }
    data.update(overrides)
    return data


def test_events_require_authentication(workspace):
    client, _ = workspace
    assert client.get("/api/dashboard").status_code == 401
    assert client.get("/api/events").status_code == 401
    assert client.post("/api/events", data=event_payload()).status_code == 401


def test_event_crud_media_search_and_dashboard_stats(workspace):
    client, engine = workspace
    register_and_login(client, "alpha@example.com")

    yesterday = (date.today() - timedelta(days=1)).isoformat()
    next_week = (date.today() + timedelta(days=7)).isoformat()
    tomorrow = (date.today() + timedelta(days=1)).isoformat()

    created = client.post(
        "/api/events",
        data=event_payload(event_date=next_week, name="Later Event"),
        files={
            "banner": ("banner.png", png_bytes((20, 40, 60)), "image/png"),
            "logo": ("logo.png", png_bytes((80, 90, 100)), "image/png"),
        },
    )
    assert created.status_code == 201
    ev1 = created.json()
    assert ev1["status"] == "draft"
    assert ev1["has_banner"] is True and ev1["has_logo"] is True
    assert ev1["contact_email"] == "contact@example.com"
    assert client.get(f"/api/events/{ev1['id']}/banner").status_code == 200
    assert client.get(f"/api/events/{ev1['id']}/logo").status_code == 200

    ev2 = client.post(
        "/api/events",
        data=event_payload(
            event_date=tomorrow,
            name="Sooner Online Event",
            event_type="online",
            venue="",
            online_event_url="https://meet.example.com/room",
        ),
    ).json()
    ev3 = client.post(
        "/api/events",
        data=event_payload(event_date=yesterday, name="Past Event"),
    ).json()
    assert ev2["has_banner"] is False and ev2["has_logo"] is False

    # Draft events must NOT count as active published events
    dash = client.get("/api/dashboard")
    assert dash.status_code == 200
    body = dash.json()
    assert body["stats"] == {
        "total_events": 3,
        "active_events": 0,
        "upcoming_count": 2,
        "past_count": 1,
        "total_registrations": 0,
    }
    assert [e["name"] for e in body["upcoming_events"]] == [
        "Sooner Online Event",
        "Later Event",
    ]
    assert [e["name"] for e in body["past_events"]] == ["Past Event"]
    assert body["recent_registrations"] == []

    # When one upcoming event is marked published, active_events increments to 1
    with Session(engine) as db:
        db.execute(
            update(Event).where(Event.id == ev2["id"]).values(status="published")
        )
        db.commit()
    assert client.get("/api/dashboard").json()["stats"]["active_events"] == 1

    # Search and status filtering
    assert [e["name"] for e in client.get("/api/events?search=Online").json()] == [
        "Sooner Online Event"
    ]
    assert [e["name"] for e in client.get("/api/events?status=published").json()] == [
        "Sooner Online Event"
    ]

    # Update & media removal
    updated = client.put(
        f"/api/events/{ev1['id']}",
        data=event_payload(
            name="Updated Later Event",
            event_date=next_week,
            remove_banner="true",
        ),
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Updated Later Event"
    assert updated.json()["has_banner"] is False
    assert client.get(f"/api/events/{ev1['id']}/banner").status_code == 404

    assert client.delete(f"/api/events/{ev3['id']}").status_code == 204
    assert client.get(f"/api/events/{ev3['id']}").status_code == 404
    assert client.get("/api/dashboard").json()["stats"]["total_events"] == 2


def test_event_validation_rejects_invalid_inputs(workspace):
    client, _ = workspace
    register_and_login(client, "val@example.com")

    assert (
        client.post(
            "/api/events",
            data=event_payload(start_time="15:00", end_time="14:00"),
        ).status_code
        == 422
    )
    assert (
        client.post("/api/events", data=event_payload(event_type="hybrid")).status_code
        == 422
    )
    assert (
        client.post(
            "/api/events",
            data=event_payload(event_type="offline", venue=""),
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/events",
            data=event_payload(
                event_type="online", venue="", online_event_url="not-a-url"
            ),
        ).status_code
        == 422
    )
    assert (
        client.post("/api/events", data=event_payload(contact_phone="abc")).status_code
        == 422
    )
    assert (
        client.post(
            "/api/events",
            data=event_payload(),
            files={"banner": ("bad.png", b"not-an-image", "image/png")},
        ).status_code
        == 422
    )


def test_organization_isolation_and_csrf(workspace):
    client, _ = workspace
    register_and_login(client, "org1@example.com")
    ev = client.post(
        "/api/events",
        data=event_payload(),
        files={"logo": ("logo.png", png_bytes(), "image/png")},
    ).json()

    assert (
        client.post(
            "/api/events",
            data=event_payload(),
            headers={"X-EventFlow-Request": ""},
        ).status_code
        == 403
    )

    register_and_login(client, "org2@example.com")
    assert client.get("/api/events").json() == []
    assert client.get("/api/dashboard").json()["stats"]["total_events"] == 0
    assert client.get(f"/api/events/{ev['id']}").status_code == 404
    assert client.get(f"/api/events/{ev['id']}/logo").status_code == 404
    assert (
        client.put(f"/api/events/{ev['id']}", data=event_payload()).status_code == 404
    )
    assert client.delete(f"/api/events/{ev['id']}").status_code == 404
