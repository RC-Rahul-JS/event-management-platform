import csv
import io
import secrets
from datetime import date, datetime, timedelta
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app import logos
from app.main import app
from app.models import Base, Registration
from app.organizations import get_session


@pytest.fixture
def workspace(tmp_path, monkeypatch):
    monkeypatch.setenv("JWT_SECRET", secrets.token_urlsafe(48))
    monkeypatch.setenv("COOKIE_SECURE", "true")
    monkeypatch.setenv("DB_PASSWORD", "unused")
    monkeypatch.setenv("SMTP_HOST", "")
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


def png_bytes():
    buf = BytesIO()
    Image.new("RGB", (8, 8), (13, 148, 136)).save(buf, "PNG")
    return buf.getvalue()


def register_org_and_event(client, email="mgmt@example.com"):
    password = secrets.token_urlsafe(18)
    assert (
        client.post(
            "/api/auth/register",
            data={
                "name": f"Org {email.split('@')[0]}",
                "email": email,
                "phone": "+91 98765 43210",
                "description": "Organizer bio",
                "password": password,
            },
            files={"logo": ("logo.png", png_bytes(), "image/png")},
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/auth/login", json={"email": email, "password": password}
        ).status_code
        == 200
    )

    tomorrow = (date.today() + timedelta(days=4)).isoformat()
    ev = client.post(
        "/api/events",
        data={
            "name": "DevConf 2026",
            "description": "Engineering conference",
            "category": "Conference",
            "event_date": tomorrow,
            "start_time": "09:00",
            "end_time": "17:00",
            "event_type": "offline",
            "venue": "Expo Center",
            "online_event_url": "",
            "organizer_name": "DevConf Team",
            "contact_email": email,
            "contact_phone": "+91 98765 43210",
        },
    ).json()
    eid = ev["id"]

    lp = client.get(f"/api/events/{eid}/landing-page").json()
    assert (
        client.put(
            f"/api/events/{eid}/landing-page",
            json={
                "template": lp["template"],
                "heading": lp["heading"],
                "subheading": lp["subheading"],
                "description": lp["description"],
                "highlights": lp["highlights"],
                "banner": lp["banner"],
                "theme_settings": lp["theme_settings"],
                "sections": lp["sections"],
            },
        ).status_code
        == 200
    )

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
            "id": "notes",
            "label": "Dietary or Access Notes",
            "type": "long_text",
            "required": False,
            "options": [],
        },
        {
            "id": "tracks",
            "label": "Tracks",
            "type": "checkbox",
            "required": True,
            "options": ["AI", "Cloud", "Security"],
        },
    ]
    assert (
        client.put(
            f"/api/events/{eid}/registration-form", json={"fields": fields}
        ).status_code
        == 200
    )

    now = datetime.now().replace(microsecond=0)
    assert (
        client.put(
            f"/api/events/{eid}/registration-settings",
            json={
                "max_registrations": 4,
                "registration_start_at": (now - timedelta(hours=2)).isoformat(),
                "registration_end_at": (now + timedelta(days=3)).isoformat(),
            },
        ).status_code
        == 200
    )
    cat_gen = client.post(
        f"/api/events/{eid}/tickets",
        json={"name": "General Admission", "capacity": 2},
    ).json()
    cat_vip = client.post(
        f"/api/events/{eid}/tickets",
        json={"name": "VIP Pass", "capacity": 5},
    ).json()
    assert client.post(f"/api/events/{eid}/publish").status_code == 200
    return ev, cat_gen, cat_vip


def test_management_auth_and_cross_org_isolation(workspace):
    client_a, _ = workspace
    ev, _, _ = register_org_and_event(client_a, "owner_a@example.com")
    eid = ev["id"]

    anon = TestClient(
        app, base_url="https://testserver", headers={"X-EventFlow-Request": "1"}
    )
    assert anon.get(f"/api/events/{eid}/statistics").status_code == 401
    assert anon.get(f"/api/events/{eid}/participants").status_code == 401
    assert anon.get(f"/api/events/{eid}/participants/1").status_code == 401
    assert anon.get(f"/api/events/{eid}/participants/export").status_code == 401
    assert anon.post(f"/api/events/{eid}/cancel").status_code == 401

    client_b = TestClient(
        app, base_url="https://testserver", headers={"X-EventFlow-Request": "1"}
    )
    register_org_and_event(client_b, "owner_b@example.com")
    assert client_b.get(f"/api/events/{eid}/statistics").status_code == 404
    assert client_b.get(f"/api/events/{eid}/participants").status_code == 404
    assert client_b.get(f"/api/events/{eid}/participants/1").status_code == 404
    assert client_b.get(f"/api/events/{eid}/participants/export").status_code == 404
    assert client_b.post(f"/api/events/{eid}/cancel").status_code == 404


def test_statistics_timeline_search_filters_details_csv_and_cancel(workspace):
    client, engine = workspace
    ev, cat_gen, cat_vip = register_org_and_event(client)
    eid = ev["id"]
    slug = ev["slug"]

    anon = TestClient(
        app, base_url="https://testserver", headers={"X-EventFlow-Request": "1"}
    )

    r1 = anon.post(
        f"/api/public/events/{slug}/register",
        json={
            "ticket_category_id": cat_gen["id"],
            "answers": {
                "full_name": "Asha, Verma",
                "email": "asha@example.com",
                "phone": "9876500001",
                "notes": '=CMD|"/C calc"!A0',
                "tracks": ["AI", "Cloud"],
            },
        },
    )
    assert r1.status_code == 201

    r2 = anon.post(
        f"/api/public/events/{slug}/register",
        json={
            "ticket_category_id": cat_vip["id"],
            "answers": {
                "full_name": 'Rohan "Max" Singh',
                "email": "rohan@example.com",
                "phone": "+91 91234 56789",
                "notes": "Line1\n+SUM(1,2)",
                "tracks": ["Security"],
            },
        },
    )
    assert r2.status_code == 201

    # Move r1's created_at back 2 days relative to r2 so timeline always includes 1 zero-registration day
    with Session(engine) as db:
        reg1 = db.scalar(
            select(Registration).where(
                Registration.registration_id == r1.json()["registration_id"]
            )
        )
        reg2 = db.scalar(
            select(Registration).where(
                Registration.registration_id == r2.json()["registration_id"]
            )
        )
        two_days_ago = reg2.created_at - timedelta(days=2)
        reg1.created_at = two_days_ago
        db.commit()

    stats = client.get(f"/api/events/{eid}/statistics").json()
    assert stats["total_registrations"] == 2
    assert stats["max_registrations"] == 4
    assert stats["event_remaining"] == 2
    cats = {c["id"]: c for c in stats["categories"]}
    assert cats[cat_gen["id"]]["registered_count"] == 1
    assert cats[cat_gen["id"]]["remaining"] == 1
    assert cats[cat_vip["id"]]["registered_count"] == 1
    # VIP capacity is 5, capped by event_remaining=2
    assert cats[cat_vip["id"]]["remaining"] == 2

    timeline = stats["registrations_over_time"]
    assert len(timeline) == 3
    assert [pt["count"] for pt in timeline] == [1, 0, 1]

    # Search by name, email, and phone (case-insensitive)
    by_name = client.get(
        f"/api/events/{eid}/participants", params={"search": "asha"}
    ).json()
    assert by_name["filtered_count"] == 1
    assert by_name["participants"][0]["registration_id"] == r1.json()["registration_id"]

    by_email = client.get(
        f"/api/events/{eid}/participants", params={"search": "ROHAN@EXAMPLE.COM"}
    ).json()
    assert by_email["filtered_count"] == 1
    assert (
        by_email["participants"][0]["registration_id"] == r2.json()["registration_id"]
    )

    by_phone = client.get(
        f"/api/events/{eid}/participants", params={"search": "91234"}
    ).json()
    assert by_phone["filtered_count"] == 1

    # Filter by category and registration date + combined search
    by_cat = client.get(
        f"/api/events/{eid}/participants", params={"category_id": cat_vip["id"]}
    ).json()
    assert by_cat["filtered_count"] == 1

    by_date = client.get(
        f"/api/events/{eid}/participants",
        params={"reg_date": two_days_ago.date().isoformat()},
    ).json()
    assert by_date["filtered_count"] == 1
    assert by_date["participants"][0]["registration_id"] == r1.json()["registration_id"]

    combined_empty = client.get(
        f"/api/events/{eid}/participants",
        params={
            "search": "asha",
            "category_id": cat_vip["id"],
        },
    ).json()
    assert combined_empty["filtered_count"] == 0

    # Participant details include dynamic fields & preserve historical labels after form edit
    pid = by_name["participants"][0]["id"]
    client.put(
        f"/api/events/{eid}/registration-form",
        json={
            "fields": [
                {
                    "id": "email",
                    "label": "Changed Label Email",
                    "type": "email",
                    "required": True,
                    "options": [],
                }
            ]
        },
    )
    detail = client.get(f"/api/events/{eid}/participants/{pid}").json()
    labels = [f["label"] for f in detail["submitted_fields"]]
    assert "Full Name" in labels
    assert "Tracks" in labels
    tracks_field = next(f for f in detail["submitted_fields"] if f["id"] == "tracks")
    assert tracks_field["value"] == ["AI", "Cloud"]

    # CSV export handles commas, quotes, newlines, checkboxes & formula injection + filters
    csv_all = client.get(f"/api/events/{eid}/participants/export")
    assert csv_all.status_code == 200
    assert csv_all.headers["content-type"].startswith("text/csv")
    parsed_all = list(csv.reader(io.StringIO(csv_all.text)))
    assert len(parsed_all) == 3  # header + 2 rows
    header = parsed_all[0]
    assert "Registration Reference" in header
    assert "Tracks" in header
    notes_idx = header.index("Dietary or Access Notes")
    tracks_idx = header.index("Tracks")
    phone_idx = header.index("Phone")

    # Rows ordered desc: Rohan first, Asha second
    rohan_row, asha_row = parsed_all[1], parsed_all[2]
    assert asha_row[notes_idx].startswith("'=CMD")
    assert asha_row[tracks_idx] == "AI, Cloud"
    assert rohan_row[phone_idx].startswith("'+91")
    assert '"Max"' in rohan_row[1]

    csv_filtered = client.get(
        f"/api/events/{eid}/participants/export", params={"search": "asha"}
    )
    parsed_filtered = list(csv.reader(io.StringIO(csv_filtered.text)))
    assert len(parsed_filtered) == 2  # header + Asha only

    # Cancel event stops public access & new registrations while preserving records
    cancelled = client.post(f"/api/events/{eid}/cancel")
    assert cancelled.status_code == 200
    assert cancelled.json()["event"]["status"] == "cancelled"
    assert anon.get(f"/api/public/events/{slug}").status_code == 404
    assert (
        anon.post(
            f"/api/public/events/{slug}/register",
            json={
                "ticket_category_id": cat_gen["id"],
                "answers": {
                    "full_name": "Late Attendee",
                    "email": "late@example.com",
                    "phone": "9876543210",
                    "tracks": ["AI"],
                },
            },
        ).status_code
        == 409
    )
    assert client.get(f"/api/events/{eid}/participants").json()["total_count"] == 2
