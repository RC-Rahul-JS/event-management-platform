import secrets
from datetime import date, datetime, timedelta
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app import logos
from app.main import app
from app.models import Base, Event, TicketCategory
from app.organizations import get_session
from app.tickets import compute_event_availability, validate_registration_eligibility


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


def register_and_login(client, email):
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
    return reg.json()


def create_event(client, email, name="TechFest 2027", with_media=False):
    tomorrow = (date.today() + timedelta(days=5)).isoformat()
    files = {}
    if with_media:
        files = {
            "banner": ("banner.png", png_bytes(), "image/png"),
            "logo": ("logo.png", png_bytes(), "image/png"),
        }
    res = client.post(
        "/api/events",
        data={
            "name": name,
            "description": "Annual engineering summit",
            "category": "Conference",
            "event_date": tomorrow,
            "start_time": "09:30",
            "end_time": "17:00",
            "event_type": "offline",
            "venue": "Main Convention Center",
            "online_event_url": "",
            "organizer_name": "EventFlow Team",
            "contact_email": email,
            "contact_phone": "+91 98765 43210",
        },
        files=files or None,
    )
    assert res.status_code == 201
    return res.json()


def test_tickets_and_publishing_require_auth(workspace):
    client = workspace
    assert client.get("/api/events/1/tickets").status_code == 401
    assert client.put("/api/events/1/registration-settings", json={}).status_code == 401
    assert (
        client.post(
            "/api/events/1/tickets", json={"name": "General", "capacity": 50}
        ).status_code
        == 401
    )
    assert client.get("/api/events/1/publish-status").status_code == 401
    assert client.post("/api/events/1/publish").status_code == 401
    assert client.post("/api/events/1/unpublish").status_code == 401
    assert client.post("/api/events/1/registration-close").status_code == 401


def test_ticket_categories_settings_and_capacity_calculations(workspace):
    client = workspace
    register_and_login(client, "tickets@example.com")
    ev = create_event(client, "tickets@example.com")
    eid = ev["id"]

    now = datetime.now().replace(microsecond=0)
    start_str = (now - timedelta(hours=1)).isoformat()
    end_str = (now + timedelta(days=2)).isoformat()

    # Reject invalid registration window
    bad_dates = client.put(
        f"/api/events/{eid}/registration-settings",
        json={
            "max_registrations": 100,
            "registration_start_at": end_str,
            "registration_end_at": start_str,
        },
    )
    assert bad_dates.status_code == 422

    # Save valid registration settings
    saved_settings = client.put(
        f"/api/events/{eid}/registration-settings",
        json={
            "max_registrations": 80,
            "registration_start_at": start_str,
            "registration_end_at": end_str,
        },
    )
    assert saved_settings.status_code == 200
    assert saved_settings.json()["settings"]["max_registrations"] == 80

    # Create categories
    gen = client.post(
        f"/api/events/{eid}/tickets",
        json={"name": "General Admission", "capacity": 60},
    )
    assert gen.status_code == 201
    assert gen.json()["is_free"] is True
    assert gen.json()["remaining"] == 60

    vip = client.post(
        f"/api/events/{eid}/tickets",
        json={"name": "VIP Pass", "capacity": 120},
    )
    assert vip.status_code == 201
    # Category capacity 120 capped by overall event limit 80
    assert vip.json()["remaining"] == 80

    # Reject duplicate category name and zero capacity
    assert (
        client.post(
            f"/api/events/{eid}/tickets",
            json={"name": "general admission", "capacity": 10},
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/api/events/{eid}/tickets",
            json={"name": "Student Pass", "capacity": 0},
        ).status_code
        == 422
    )

    # Edit and delete
    edited = client.put(
        f"/api/events/{eid}/tickets/{vip.json()['id']}",
        json={"name": "VIP Executive", "capacity": 25},
    )
    assert edited.status_code == 200
    assert edited.json()["name"] == "VIP Executive"
    assert edited.json()["remaining"] == 25

    assert (
        client.delete(f"/api/events/{eid}/tickets/{vip.json()['id']}").status_code
        == 204
    )

    # Verify reusable availability helper enforces event cap, category cap, and dates
    event_obj = Event(
        id=eid,
        organization_id=1,
        name=ev["name"],
        slug=ev["slug"],
        description=ev["description"],
        category=ev["category"],
        event_date=date.today() + timedelta(days=5),
        start_time=datetime.strptime("09:30", "%H:%M").time(),
        end_time=datetime.strptime("17:00", "%H:%M").time(),
        event_type="offline",
        venue="Hall",
        organizer_name="Team",
        contact_email="tickets@example.com",
        contact_phone="9876543210",
        status="published",
        max_registrations=15,
        registration_start_at=now - timedelta(hours=1),
        registration_end_at=now + timedelta(hours=4),
        registration_closed=False,
    )
    cat_a = TicketCategory(
        id=1,
        event_id=eid,
        name="General",
        capacity=20,
        created_at=now,
        updated_at=now,
    )
    cat_b = TicketCategory(
        id=2,
        event_id=eid,
        name="Student",
        capacity=5,
        created_at=now,
        updated_at=now,
    )

    summary, cats = compute_event_availability(
        event_obj,
        [cat_a, cat_b],
        now=now,
        category_counts={1: 10, 2: 2},
        total_registrations=12,
    )
    assert summary.event_remaining == 3
    assert summary.accepting_registrations is True
    # General own=10 capped to event_remaining=3; Student own=3 equals event_remaining=3
    assert [c.remaining for c in cats] == [3, 3]
    chosen = validate_registration_eligibility(
        event_obj,
        [cat_a, cat_b],
        1,
        now=now,
        category_counts={1: 10, 2: 2},
        total_registrations=12,
    )
    assert chosen.name == "General"

    # Full event rejects registration
    with pytest.raises(Exception) as exc_full:
        validate_registration_eligibility(
            event_obj,
            [cat_a],
            1,
            now=now,
            category_counts={1: 15},
            total_registrations=15,
        )
    assert exc_full.value.status_code == 409

    # Future start window rejects registration
    event_obj.registration_start_at = now + timedelta(hours=2)
    summary_future, _ = compute_event_availability(event_obj, [cat_a], now=now)
    assert summary_future.state == "not_started"
    assert summary_future.accepting_registrations is False

    # Ended window rejects registration
    event_obj.registration_start_at = now - timedelta(hours=4)
    event_obj.registration_end_at = now - timedelta(minutes=5)
    summary_ended, _ = compute_event_availability(event_obj, [cat_a], now=now)
    assert summary_ended.state == "ended"
    assert summary_ended.accepting_registrations is False


def test_unique_slugs_stable_rename_publish_unpublish_and_public_access(workspace):
    client = workspace
    org = register_and_login(client, "pub@example.com")
    ev1 = create_event(client, "pub@example.com", name="Summit 2027", with_media=True)
    ev2 = create_event(client, "pub@example.com", name="Summit 2027")
    assert ev1["slug"] == "summit-2027"
    assert ev2["slug"] == "summit-2027-2"

    # Renaming event keeps public slug stable
    renamed = client.put(
        f"/api/events/{ev1['id']}",
        data={
            "name": "Summit 2027 Updated",
            "description": ev1["description"],
            "category": ev1["category"],
            "event_date": ev1["event_date"],
            "start_time": "09:30",
            "end_time": "17:00",
            "event_type": "offline",
            "venue": ev1["venue"],
            "online_event_url": "",
            "organizer_name": ev1["organizer_name"],
            "contact_email": ev1["contact_email"],
            "contact_phone": ev1["contact_phone"],
        },
    )
    assert renamed.status_code == 200
    assert renamed.json()["slug"] == "summit-2027"

    # Draft cannot be published until landing page, form, tickets & settings exist
    assert client.post(f"/api/events/{ev1['id']}/publish").status_code == 422

    # Unpublished event is strictly 404 publicly (including public media)
    anon = TestClient(
        app, base_url="https://testserver", headers={"X-EventFlow-Request": "1"}
    )
    assert anon.get("/api/public/events/summit-2027").status_code == 404
    assert anon.get("/api/public/events/summit-2027/logo").status_code == 404

    # Save landing page (with section image), registration form, settings & ticket category
    upload = client.post(
        f"/api/events/{ev1['id']}/landing-page/images",
        data={"kind": "section"},
        files={"image": ("about.png", png_bytes(), "image/png")},
    )
    assert upload.status_code == 201
    about_img = upload.json()["filename"]

    lp = client.get(f"/api/events/{ev1['id']}/landing-page").json()
    lp["sections"][0]["data"]["image"] = about_img
    assert (
        client.put(
            f"/api/events/{ev1['id']}/landing-page",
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

    form = client.get(f"/api/events/{ev1['id']}/registration-form").json()
    assert (
        client.put(
            f"/api/events/{ev1['id']}/registration-form",
            json={"fields": form["fields"]},
        ).status_code
        == 200
    )

    now = datetime.now().replace(microsecond=0)
    assert (
        client.put(
            f"/api/events/{ev1['id']}/registration-settings",
            json={
                "max_registrations": 200,
                "registration_start_at": (now - timedelta(hours=1)).isoformat(),
                "registration_end_at": (now + timedelta(days=1)).isoformat(),
            },
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/events/{ev1['id']}/tickets",
            json={"name": "Student Pass", "capacity": 100},
        ).status_code
        == 201
    )

    pub_status = client.get(f"/api/events/{ev1['id']}/publish-status")
    assert pub_status.status_code == 200
    assert pub_status.json()["can_publish"] is True

    published = client.post(f"/api/events/{ev1['id']}/publish")
    assert published.status_code == 200
    assert published.json()["event"]["status"] == "published"

    # Public page accessible without login & excludes private organization_id
    pub_page = anon.get("/api/public/events/summit-2027")
    assert pub_page.status_code == 200
    body = pub_page.json()
    assert "organization_id" not in body["event"]
    assert body["event"]["slug"] == "summit-2027"
    assert len(body["registration_fields"]) == 3
    assert body["categories"][0]["name"] == "Student Pass"
    assert body["categories"][0]["is_free"] is True
    assert body["availability"]["accepting_registrations"] is True

    # Published event media accessible; org logo still protected; unreferenced files blocked
    assert anon.get("/api/public/events/summit-2027/logo").status_code == 200
    assert (
        anon.get(f"/api/public/events/summit-2027/images/{about_img}").status_code
        == 200
    )
    assert (
        anon.get("/api/public/events/summit-2027/images/not-real.png").status_code
        == 404
    )
    assert anon.get(f"/api/organizations/{org['id']}/logo").status_code == 401

    # Closing registrations keeps published landing page visible
    closed = client.post(f"/api/events/{ev1['id']}/registration-close")
    assert closed.status_code == 200
    assert closed.json()["event"]["status"] == "published"
    assert closed.json()["event"]["registration_closed"] is True

    pub_closed = anon.get("/api/public/events/summit-2027")
    assert pub_closed.status_code == 200
    assert pub_closed.json()["availability"]["state"] == "manually_closed"
    assert pub_closed.json()["availability"]["accepting_registrations"] is False

    # Unpublish removes public visibility cleanly
    unpub = client.post(f"/api/events/{ev1['id']}/unpublish")
    assert unpub.status_code == 200
    assert unpub.json()["event"]["status"] == "draft"
    assert anon.get("/api/public/events/summit-2027").status_code == 404
    assert anon.get("/api/public/events/summit-2027/logo").status_code == 404


def test_tickets_and_publishing_cross_org_isolation(workspace):
    client_a = workspace
    register_and_login(client_a, "org_a@example.com")
    ev = create_event(client_a, "org_a@example.com")
    eid = ev["id"]

    client_b = TestClient(
        app, base_url="https://testserver", headers={"X-EventFlow-Request": "1"}
    )
    register_and_login(client_b, "org_b@example.com")

    assert client_b.get(f"/api/events/{eid}/tickets").status_code == 404
    assert (
        client_b.put(f"/api/events/{eid}/registration-settings", json={}).status_code
        == 404
    )
    assert (
        client_b.post(
            f"/api/events/{eid}/tickets", json={"name": "VIP", "capacity": 10}
        ).status_code
        == 404
    )
    assert client_b.get(f"/api/events/{eid}/publish-status").status_code == 404
    assert client_b.post(f"/api/events/{eid}/publish").status_code == 404
