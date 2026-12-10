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


def png_bytes(color=(15, 118, 110)):
    buf = BytesIO()
    Image.new("RGB", (8, 8), color).save(buf, "PNG")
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
            "name": "Builder Summit",
            "description": "Default event description",
            "category": "Conference",
            "event_date": tomorrow,
            "start_time": "09:30",
            "end_time": "17:30",
            "event_type": "offline",
            "venue": "Convention Center",
            "online_event_url": "",
            "organizer_name": "Summit Team",
            "contact_email": email,
            "contact_phone": "+91 98765 11111",
        },
    )
    assert ev.status_code == 201
    return ev.json()


def test_landing_page_requires_auth(workspace):
    client = workspace
    assert client.get("/api/events/1/landing-page").status_code == 401
    assert (
        client.put(
            "/api/events/1/landing-page",
            json={
                "heading": "Test",
                "description": "Test",
                "sections": [],
            },
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/events/1/landing-page/images",
            files={"image": ("img.png", png_bytes(), "image/png")},
        ).status_code
        == 401
    )


def test_default_customize_all_seven_sections_and_cleanup(workspace):
    client = workspace
    ev = create_org_and_event(client, "host@example.com")
    eid = ev["id"]

    # Initial load uses event defaults
    default_res = client.get(f"/api/events/{eid}/landing-page")
    assert default_res.status_code == 200
    default_body = default_res.json()
    assert default_body["saved"] is False
    assert default_body["heading"] == "Builder Summit"
    assert len(default_body["sections"]) == 3

    # Upload banner, about image, speaker photo, sponsor logo
    banner_up = client.post(
        f"/api/events/{eid}/landing-page/images",
        data={"kind": "banner"},
        files={"image": ("b.png", png_bytes((1, 2, 3)), "image/png")},
    )
    about_up = client.post(
        f"/api/events/{eid}/landing-page/images",
        data={"kind": "section"},
        files={"image": ("a.png", png_bytes((4, 5, 6)), "image/png")},
    )
    speaker_up = client.post(
        f"/api/events/{eid}/landing-page/images",
        data={"kind": "speaker"},
        files={"image": ("s.png", png_bytes((7, 8, 9)), "image/png")},
    )
    sponsor_up = client.post(
        f"/api/events/{eid}/landing-page/images",
        data={"kind": "sponsor"},
        files={"image": ("sp.png", png_bytes((10, 11, 12)), "image/png")},
    )
    for r in (banner_up, about_up, speaker_up, sponsor_up):
        assert r.status_code == 201
        assert client.get(r.json()["url"]).status_code == 200

    payload = {
        "template": "modern",
        "heading": "Custom Summit Heading",
        "subheading": "Two days of practical engineering",
        "description": "Custom landing page description.",
        "highlights": ["Keynote talks", "Hands-on labs"],
        "banner": banner_up.json()["filename"],
        "theme_settings": {
            "primary_color": "#1d4ed8",
            "background_color": "#ffffff",
            "text_color": "#111827",
            "font_family": "serif",
            "surface_style": "tinted",
        },
        "sections": [
            {
                "id": "sec-faq",
                "type": "faq",
                "title": "FAQs",
                "content": "Common questions",
                "data": {
                    "items": [
                        {
                            "id": "faq-1",
                            "question": "Is entry free?",
                            "answer": "Yes, registration is free.",
                        }
                    ]
                },
            },
            {
                "id": "sec-about",
                "type": "about",
                "title": "About the Event",
                "content": "Deep dive sessions.",
                "data": {"image": about_up.json()["filename"]},
            },
            {
                "id": "sec-schedule",
                "type": "schedule",
                "title": "Event Schedule",
                "content": "",
                "data": {
                    "items": [
                        {
                            "id": "sch-1",
                            "time": "10:00 AM",
                            "title": "Opening Keynote",
                            "description": "Welcome remarks",
                        }
                    ]
                },
            },
            {
                "id": "sec-speakers",
                "type": "speakers",
                "title": "Speakers / Guests",
                "content": "",
                "data": {
                    "items": [
                        {
                            "id": "spk-1",
                            "name": "Asha Rao",
                            "designation": "Staff Engineer",
                            "description": "Distributed systems",
                            "photo": speaker_up.json()["filename"],
                        }
                    ]
                },
            },
            {
                "id": "sec-sponsors",
                "type": "sponsors",
                "title": "Sponsors",
                "content": "",
                "data": {
                    "items": [
                        {
                            "id": "spn-1",
                            "name": "CloudCorp",
                            "logo": sponsor_up.json()["filename"],
                        }
                    ]
                },
            },
            {
                "id": "sec-venue",
                "type": "venue",
                "title": "Venue Details",
                "content": "",
                "data": {
                    "venue_name": "Convention Hall",
                    "address": "MG Road",
                    "location_details": "Gate 2 parking",
                    "online_details": "",
                },
            },
            {
                "id": "sec-contact",
                "type": "contact",
                "title": "Contact Information",
                "content": "",
                "data": {
                    "organizer_name": "Summit Team",
                    "contact_email": "host@example.com",
                    "contact_phone": "+91 98765 11111",
                    "additional_info": "Weekdays 9-5",
                },
            },
        ],
    }

    saved = client.put(f"/api/events/{eid}/landing-page", json=payload)
    assert saved.status_code == 200
    body = saved.json()
    assert body["saved"] is True
    assert body["heading"] == "Custom Summit Heading"
    assert body["theme_settings"]["primary_color"] == "#1D4ED8"
    assert [s["type"] for s in body["sections"]] == [
        "faq",
        "about",
        "schedule",
        "speakers",
        "sponsors",
        "venue",
        "contact",
    ]

    # Re-opening preserves custom content & order
    reloaded = client.get(f"/api/events/{eid}/landing-page").json()
    assert reloaded["saved"] is True
    assert reloaded["heading"] == "Custom Summit Heading"
    assert [s["id"] for s in reloaded["sections"]] == [
        s["id"] for s in payload["sections"]
    ]

    # Removing banner cleans up unused image file on disk
    old_banner = banner_up.json()["filename"]
    payload["banner"] = None
    assert (
        client.put(f"/api/events/{eid}/landing-page", json=payload).status_code == 200
    )
    assert not (logos.EVENT_MEDIA_DIR / old_banner).exists()

    # Deleting event cleans up remaining landing media files
    assert client.delete(f"/api/events/{eid}").status_code == 204
    assert list(logos.EVENT_MEDIA_DIR.glob(f"ev{eid}_*.png")) == []


def test_validation_and_cross_org_isolation(workspace):
    client = workspace
    ev_a = create_org_and_event(client, "orga@example.com")
    img_a = client.post(
        f"/api/events/{ev_a['id']}/landing-page/images",
        files={"image": ("a.png", png_bytes(), "image/png")},
    ).json()

    # Invalid hex color
    assert (
        client.put(
            f"/api/events/{ev_a['id']}/landing-page",
            json={
                "heading": "Ok",
                "description": "Ok",
                "theme_settings": {"primary_color": "red"},
                "sections": [],
            },
        ).status_code
        == 422
    )
    # Duplicate section IDs
    assert (
        client.put(
            f"/api/events/{ev_a['id']}/landing-page",
            json={
                "heading": "Ok",
                "description": "Ok",
                "sections": [
                    {"id": "dup", "type": "about", "title": "A", "data": {}},
                    {"id": "dup", "type": "venue", "title": "B", "data": {}},
                ],
            },
        ).status_code
        == 422
    )
    # Invalid image upload
    assert (
        client.post(
            f"/api/events/{ev_a['id']}/landing-page/images",
            files={"image": ("bad.png", b"not-image", "image/png")},
        ).status_code
        == 422
    )

    # Org B cannot access or mutate Org A's landing page or media
    ev_b = create_org_and_event(client, "orgb@example.com")
    assert client.get(f"/api/events/{ev_a['id']}/landing-page").status_code == 404
    assert (
        client.put(
            f"/api/events/{ev_a['id']}/landing-page",
            json={"heading": "Hack", "description": "Hack", "sections": []},
        ).status_code
        == 404
    )
    assert client.get(img_a["url"]).status_code == 404
    # Org B cannot reference Org A's image filename in Org B's own landing page
    assert (
        client.put(
            f"/api/events/{ev_b['id']}/landing-page",
            json={
                "heading": "Own",
                "description": "Own",
                "banner": img_a["filename"],
                "sections": [],
            },
        ).status_code
        == 422
    )
