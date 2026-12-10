import secrets
from datetime import date, timedelta
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app import logos
from app.main import app
from app.models import Base
from app.organizations import get_session
from app.registration_forms import validate_registration_answers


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
            yield client
    finally:
        app.dependency_overrides.pop(get_session)
        engine.dispose()


def png_bytes():
    buf = BytesIO()
    Image.new("RGB", (4, 4), (13, 148, 136)).save(buf, "PNG")
    return buf.getvalue()


def create_org_and_event(client, email):
    password = secrets.token_urlsafe(18)
    reg = client.post(
        "/api/auth/register",
        data={
            "name": f"Org {email.split('@')[0]}",
            "email": email,
            "phone": "+91 98765 43210",
            "description": "Organizer bio",
            "password": password,
        },
        files={"logo": ("logo.png", png_bytes(), "image/png")},
    )
    assert reg.status_code == 201
    assert (
        client.post(
            "/api/auth/login", json={"email": email, "password": password}
        ).status_code
        == 200
    )
    tomorrow = (date.today() + timedelta(days=2)).isoformat()
    ev = client.post(
        "/api/events",
        data={
            "name": "Form Builder Conf",
            "description": "Event details",
            "category": "Conference",
            "event_date": tomorrow,
            "start_time": "10:00",
            "end_time": "16:00",
            "event_type": "offline",
            "venue": "Main Hall",
            "online_event_url": "",
            "organizer_name": "Org Team",
            "contact_email": email,
            "contact_phone": "+91 98765 43210",
        },
    )
    assert ev.status_code == 201
    return ev.json()


def test_registration_form_requires_auth(workspace):
    client = workspace
    assert client.get("/api/events/1/registration-form").status_code == 401
    assert (
        client.put("/api/events/1/registration-form", json={"fields": []}).status_code
        == 401
    )


def test_default_fields_and_all_nine_types_persistence(workspace):
    client = workspace
    ev = create_org_and_event(client, "host@example.com")
    eid = ev["id"]

    default_res = client.get(f"/api/events/{eid}/registration-form")
    assert default_res.status_code == 200
    default_body = default_res.json()
    assert default_body["saved"] is False
    assert [f["id"] for f in default_body["fields"]] == [
        "full_name",
        "email",
        "phone",
    ]

    all_nine_fields = [
        {
            "id": "full_name",
            "label": "Full Name",
            "type": "short_text",
            "required": True,
            "options": [],
        },
        {
            "id": "bio",
            "label": "About Yourself",
            "type": "long_text",
            "required": False,
            "options": [],
        },
        {
            "id": "email",
            "label": "Email Address",
            "type": "email",
            "required": True,
            "options": [],
        },
        {
            "id": "phone",
            "label": "Mobile Number",
            "type": "phone",
            "required": True,
            "options": [],
        },
        {
            "id": "age",
            "label": "Age",
            "type": "number",
            "required": True,
            "options": [],
        },
        {
            "id": "college",
            "label": "Department",
            "type": "dropdown",
            "required": True,
            "options": ["CSE", "ECE", "ME"],
        },
        {
            "id": "tshirt",
            "label": "Role",
            "type": "radio",
            "required": True,
            "options": ["Student", "Professional"],
        },
        {
            "id": "tracks",
            "label": "Tracks",
            "type": "checkbox",
            "required": True,
            "options": ["AI", "Web", "Cloud"],
        },
        {
            "id": "dob",
            "label": "Date of Birth",
            "type": "date",
            "required": False,
            "options": [],
        },
    ]

    saved = client.put(
        f"/api/events/{eid}/registration-form",
        json={"fields": all_nine_fields},
    )
    assert saved.status_code == 200
    body = saved.json()
    assert body["saved"] is True
    assert len(body["fields"]) == 9
    assert body["fields"][5]["options"] == ["CSE", "ECE", "ME"]

    reloaded = client.get(f"/api/events/{eid}/registration-form").json()
    assert reloaded["saved"] is True
    assert [f["type"] for f in reloaded["fields"]] == [
        "short_text",
        "long_text",
        "email",
        "phone",
        "number",
        "dropdown",
        "radio",
        "checkbox",
        "date",
    ]


def test_form_config_validation_and_ownership(workspace):
    client = workspace
    ev_a = create_org_and_event(client, "a@example.com")

    # Missing options on dropdown/radio/checkbox
    for ctype in ("dropdown", "radio", "checkbox"):
        assert (
            client.put(
                f"/api/events/{ev_a['id']}/registration-form",
                json={
                    "fields": [
                        {
                            "id": "f1",
                            "label": "Choice",
                            "type": ctype,
                            "required": True,
                            "options": [],
                        }
                    ]
                },
            ).status_code
            == 422
        )

    # Duplicate field IDs
    assert (
        client.put(
            f"/api/events/{ev_a['id']}/registration-form",
            json={
                "fields": [
                    {
                        "id": "dup",
                        "label": "One",
                        "type": "short_text",
                        "required": True,
                    },
                    {"id": "dup", "label": "Two", "type": "email", "required": True},
                ]
            },
        ).status_code
        == 422
    )

    # CSRF check
    assert (
        client.put(
            f"/api/events/{ev_a['id']}/registration-form",
            json={"fields": []},
            headers={"X-EventFlow-Request": ""},
        ).status_code
        == 403
    )

    # Org B cannot read or modify Org A's registration form
    create_org_and_event(client, "b@example.com")
    assert client.get(f"/api/events/{ev_a['id']}/registration-form").status_code == 404
    assert (
        client.put(
            f"/api/events/{ev_a['id']}/registration-form",
            json={"fields": []},
        ).status_code
        == 404
    )


def test_reusable_answer_validator():
    fields = [
        {
            "id": "full_name",
            "label": "Full Name",
            "type": "short_text",
            "required": True,
            "options": [],
        },
        {
            "id": "email",
            "label": "Email",
            "type": "email",
            "required": True,
            "options": [],
        },
        {
            "id": "phone",
            "label": "Phone",
            "type": "phone",
            "required": True,
            "options": [],
        },
        {
            "id": "age",
            "label": "Age",
            "type": "number",
            "required": True,
            "options": [],
        },
        {
            "id": "branch",
            "label": "Branch",
            "type": "dropdown",
            "required": True,
            "options": ["CSE", "IT"],
        },
        {
            "id": "mode",
            "label": "Mode",
            "type": "radio",
            "required": True,
            "options": ["In-person", "Virtual"],
        },
        {
            "id": "tracks",
            "label": "Tracks",
            "type": "checkbox",
            "required": True,
            "options": ["AI", "Web"],
        },
        {"id": "dob", "label": "DOB", "type": "date", "required": True, "options": []},
    ]

    valid = {
        "full_name": "Rahul Choudhary",
        "email": "rahul@example.com",
        "phone": "+91 9876543210",
        "age": "22",
        "branch": "CSE",
        "mode": "In-person",
        "tracks": ["AI", "Web"],
        "dob": "2003-05-14",
    }
    assert validate_registration_answers(fields, valid) == {}

    invalid = {
        "full_name": "   ",
        "email": "not-an-email",
        "phone": "123",
        "age": "twenty",
        "branch": "Unknown",
        "mode": "Other",
        "tracks": ["AI", "InvalidTrack"],
        "dob": "14-05-2003",
    }
    errs = validate_registration_answers(fields, invalid)
    assert set(errs.keys()) == {
        "full_name",
        "email",
        "phone",
        "age",
        "branch",
        "mode",
        "tracks",
        "dob",
    }
