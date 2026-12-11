import csv
import io
import json
import secrets
from datetime import date, timedelta
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app import logos
from app.admin import create_or_update_admin
from app.main import app
from app.models import Base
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
    monkeypatch.setattr(logos, "REGISTRATION_FILES_DIR", tmp_path / "registrations")
    app.dependency_overrides[get_session] = session
    try:
        with TestClient(
            app, base_url="https://testserver", headers={"X-EventFlow-Request": "1"}
        ) as client:
            yield client, engine, tmp_path
    finally:
        app.dependency_overrides.pop(get_session)
        engine.dispose()


def png_bytes():
    buf = BytesIO()
    Image.new("RGB", (8, 8), (13, 148, 136)).save(buf, "PNG")
    return buf.getvalue()


def sample_pdf_bytes():
    return b"%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n"


def register_and_login_org(client, email="org1@example.com", name="Org One"):
    password = secrets.token_urlsafe(18)
    assert (
        client.post(
            "/api/auth/register",
            data={
                "name": name,
                "email": email,
                "phone": "+91 98765 43210",
                "description": "Organizer profile",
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
    return password


def create_publishable_event(client, email="org1@example.com"):
    tomorrow = (date.today() + timedelta(days=5)).isoformat()
    res = client.post(
        "/api/events",
        data={
            "name": "Phase 08 Summit",
            "description": "Full featured conference event.",
            "category": "Conference",
            "event_date": tomorrow,
            "start_time": "09:00",
            "end_time": "17:00",
            "event_type": "offline",
            "venue": "Main Hall",
            "online_event_url": "",
            "promo_video_url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            "organizer_name": "Summit Team",
            "contact_email": email,
            "contact_phone": "+91 98765 43210",
        },
        files=[("gallery_images", ("gal1.png", png_bytes(), "image/png"))],
    )
    assert res.status_code == 201
    ev = res.json()
    eid = ev["id"]

    lp = client.get(f"/api/events/{eid}/landing-page").json()
    assert (
        client.put(
            f"/api/events/{eid}/landing-page",
            json={
                "template": "minimal",
                "heading": lp["heading"],
                "subheading": lp["subheading"],
                "description": lp["description"],
                "highlights": lp["highlights"],
                "banner": lp["banner"],
                "theme_settings": lp["theme_settings"],
                "sections": list(reversed(lp["sections"])),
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
            "min_length": 3,
            "max_length": 40,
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
            "min_value": 18,
            "max_value": 65,
        },
        {
            "id": "id_proof",
            "label": "ID Proof",
            "type": "file",
            "required": True,
            "options": [],
        },
    ]
    assert (
        client.put(
            f"/api/events/{eid}/registration-form", json={"fields": fields}
        ).status_code
        == 200
    )

    assert (
        client.put(
            f"/api/events/{eid}/registration-settings",
            json={
                "max_registrations": 20,
                "registration_start_at": (date.today() - timedelta(days=1)).isoformat()
                + "T00:00:00",
                "registration_end_at": (date.today() + timedelta(days=4)).isoformat()
                + "T23:59:00",
            },
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/events/{eid}/tickets",
            json={"name": "General", "capacity": 10},
        ).status_code
        == 201
    )
    pub = client.post(f"/api/events/{eid}/publish")
    assert pub.status_code == 200
    return pub.json()["event"]


def test_gallery_promo_templates_and_order(workspace):
    client, _engine, _tmp = workspace
    register_and_login_org(client)
    ev = create_publishable_event(client)
    eid = ev["id"]
    slug = ev["slug"]

    assert len(ev["gallery_images"]) == 1
    assert ev["promo_video_url"] == "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    first_gal = ev["gallery_images"][0]

    # Invalid promo URL is rejected
    bad = client.put(
        f"/api/events/{eid}",
        data={
            "name": ev["name"],
            "description": ev["description"],
            "category": ev["category"],
            "event_date": ev["event_date"],
            "start_time": ev["start_time"],
            "end_time": ev["end_time"],
            "event_type": ev["event_type"],
            "venue": ev["venue"],
            "online_event_url": "",
            "promo_video_url": "javascript:alert(1)",
            "organizer_name": ev["organizer_name"],
            "contact_email": ev["contact_email"],
            "contact_phone": ev["contact_phone"],
        },
    )
    assert bad.status_code == 422

    # Add second gallery image and remove first
    upd = client.put(
        f"/api/events/{eid}",
        data={
            "name": ev["name"],
            "description": ev["description"],
            "category": ev["category"],
            "event_date": ev["event_date"],
            "start_time": ev["start_time"],
            "end_time": ev["end_time"],
            "event_type": ev["event_type"],
            "venue": ev["venue"],
            "online_event_url": "",
            "promo_video_url": ev["promo_video_url"],
            "organizer_name": ev["organizer_name"],
            "contact_email": ev["contact_email"],
            "contact_phone": ev["contact_phone"],
            "remove_gallery_images": [first_gal],
        },
        files=[("gallery_images", ("gal2.png", png_bytes(), "image/png"))],
    )
    assert upd.status_code == 200
    updated_gal = upd.json()["gallery_images"]
    assert len(updated_gal) == 1
    assert updated_gal[0] != first_gal

    # Public endpoint exposes template, section order, gallery, promo video without login
    client.post("/api/auth/logout")
    pub = client.get(f"/api/public/events/{slug}")
    assert pub.status_code == 200
    data = pub.json()
    assert data["landing"]["template"] == "minimal"
    assert len(data["landing"]["sections"]) >= 2
    assert data["event"]["gallery_images"] == updated_gal
    assert (
        data["event"]["promo_video_url"]
        == "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    )
    assert (
        client.get(f"/api/public/events/{slug}/images/{updated_gal[0]}").status_code
        == 200
    )


def test_file_upload_custom_rules_and_qr_chart_bonuses(workspace, monkeypatch):
    client, _engine, tmp_path = workspace
    register_and_login_org(client)
    ev = create_publishable_event(client)
    eid = ev["id"]
    slug = ev["slug"]

    # Reject inconsistent custom validation rules (min > max)
    bad_rules = client.put(
        f"/api/events/{eid}/registration-form",
        json={
            "fields": [
                {
                    "id": "email",
                    "label": "Email",
                    "type": "email",
                    "required": True,
                    "options": [],
                },
                {
                    "id": "age",
                    "label": "Age",
                    "type": "number",
                    "required": True,
                    "options": [],
                    "min_value": 50,
                    "max_value": 20,
                },
            ]
        },
    )
    assert bad_rules.status_code == 422

    pub_data = client.get(f"/api/public/events/{slug}").json()
    ticket_id = pub_data["categories"][0]["id"]

    # Logout so we test unauthenticated public registration
    client.post("/api/auth/logout")

    # Failed rule check (age < 18, name < 3) must NOT leave orphan uploaded files
    reg_dir = tmp_path / "registrations"
    fail_res = client.post(
        f"/api/public/events/{slug}/register",
        data={
            "ticket_category_id": str(ticket_id),
            "answers_json": json.dumps(
                {
                    "full_name": "Al",
                    "email": "alice@example.com",
                    "phone": "+91 98765 00000",
                    "age": "12",
                }
            ),
            "submission_key": "k-fail-1",
        },
        files={"file_id_proof": ("id.pdf", sample_pdf_bytes(), "application/pdf")},
    )
    assert fail_res.status_code == 422
    assert not any(reg_dir.glob("*")) if reg_dir.exists() else True

    # Reject dangerous executable / invalid content disguised as .pdf
    bad_file = client.post(
        f"/api/public/events/{slug}/register",
        data={
            "ticket_category_id": str(ticket_id),
            "answers_json": json.dumps(
                {
                    "full_name": "Alice Tester",
                    "email": "alice@example.com",
                    "phone": "+91 98765 00000",
                    "age": "24",
                }
            ),
            "submission_key": "k-bad-file",
        },
        files={
            "file_id_proof": ("evil.pdf", b"MZ\x90\x00not a pdf", "application/pdf")
        },
    )
    assert bad_file.status_code == 422
    assert not any(reg_dir.glob("*")) if reg_dir.exists() else True

    # Valid registration with real PDF upload
    ok = client.post(
        f"/api/public/events/{slug}/register",
        data={
            "ticket_category_id": str(ticket_id),
            "answers_json": json.dumps(
                {
                    "full_name": "Alice Tester",
                    "email": "alice@example.com",
                    "phone": "+91 98765 00000",
                    "age": "24",
                }
            ),
            "submission_key": "k-ok-1",
        },
        files={
            "file_id_proof": ("passport.pdf", sample_pdf_bytes(), "application/pdf")
        },
    )
    assert ok.status_code == 201
    receipt = ok.json()
    token = receipt["receipt_token"]

    # Verify QR PDF ticket bonus downloads valid PDF with non-PII QR payload
    import qrcode

    qr_payloads = []
    orig_add_data = qrcode.QRCode.add_data

    def capture_qr(self, data, *args, **kwargs):
        qr_payloads.append(data)
        return orig_add_data(self, data, *args, **kwargs)

    monkeypatch.setattr(qrcode.QRCode, "add_data", capture_qr)
    ticket_pdf = client.get(f"/api/public/registrations/{token}/ticket.pdf")
    assert ticket_pdf.status_code == 200
    assert ticket_pdf.headers["content-type"].startswith("application/pdf")
    assert ticket_pdf.content.startswith(b"%PDF-")
    assert qr_payloads == [f"EVENTFLOW:{receipt['registration_id']}"]
    assert "alice@example.com" not in qr_payloads[0]

    # Another org cannot download participant's private file
    register_and_login_org(client, email="other@example.com", name="Org Two")
    assert (
        client.get(f"/api/events/{eid}/participants/1/files/id_proof").status_code
        == 404
    )


def test_file_download_csv_chart_and_admin_moderation(workspace):
    client, engine, _tmp = workspace
    org1_pw = register_and_login_org(
        client, email="owner@example.com", name="Owner Org"
    )
    ev = create_publishable_event(client, email="owner@example.com")
    eid = ev["id"]
    slug = ev["slug"]

    # Seed a platform admin in DB
    admin_pw = secrets.token_urlsafe(16)
    with Session(engine) as db:
        create_or_update_admin(
            db, name="Platform Admin", email="admin@example.com", password=admin_pw
        )
        db.commit()

    # Org session must be rejected by admin routes; admin cannot be created publicly
    assert client.get("/api/admin/dashboard").status_code == 401

    # Register a participant publicly with a PDF upload
    ticket_id = client.get(f"/api/public/events/{slug}").json()["categories"][0]["id"]
    client.post("/api/auth/logout")
    reg = client.post(
        f"/api/public/events/{slug}/register",
        data={
            "ticket_category_id": str(ticket_id),
            "answers_json": json.dumps(
                {
                    "full_name": "Bob Builder",
                    "email": "bob@example.com",
                    "phone": "+91 98111 22334",
                    "age": "29",
                }
            ),
            "submission_key": "k-bob",
        },
        files={"file_id_proof": ("badge.pdf", sample_pdf_bytes(), "application/pdf")},
    )
    assert reg.status_code == 201
    reg_id = reg.json()["registration_id"]

    # Log back in as owner org to verify private file download, CSV privacy, and chart series
    assert (
        client.post(
            "/api/auth/login", json={"email": "owner@example.com", "password": org1_pw}
        ).status_code
        == 200
    )
    parts = client.get(f"/api/events/{eid}/participants").json()
    assert len(parts["participants"]) == 1
    pid = parts["participants"][0]["id"]

    dl = client.get(f"/api/events/{eid}/participants/{pid}/files/id_proof")
    assert dl.status_code == 200
    assert dl.content == sample_pdf_bytes()

    csv_res = client.get(f"/api/events/{eid}/participants/export")
    assert csv_res.status_code == 200
    rows = list(csv.reader(io.StringIO(csv_res.text.lstrip("\ufeff"))))
    assert any("Uploaded: badge.pdf" in cell for cell in rows[1])
    assert not any("registrations/" in cell for cell in rows[1])

    stats = client.get(f"/api/events/{eid}/statistics").json()
    assert stats["total_registrations"] == 1
    assert any(pt["count"] == 1 for pt in stats["registrations_over_time"])

    # Admin login and isolation
    assert (
        client.post(
            "/api/admin/login",
            json={"email": "admin@example.com", "password": admin_pw},
        ).status_code
        == 200
    )
    dash = client.get("/api/admin/dashboard").json()
    assert dash["total_organizations"] == 1
    assert dash["active_organizations"] == 1
    assert dash["inactive_organizations"] == 0
    assert dash["total_events"] == 1
    assert dash["published_events"] == 1
    assert dash["total_registrations"] == 1
    assert len(dash["recent_organizations"]) == 1
    assert len(dash["recent_events"]) == 1

    # Admin organization filters, details, and logo without leaking PII or secrets
    filtered_orgs = client.get(
        "/api/admin/organizations", params={"search": "owner", "status": "active"}
    ).json()
    assert len(filtered_orgs) == 1
    assert filtered_orgs[0]["registrations_count"] == 1
    org_detail = client.get(f"/api/admin/organizations/{filtered_orgs[0]['id']}").json()
    assert "password_hash" not in org_detail
    assert len(org_detail["events"]) == 1
    assert (
        client.get(
            f"/api/admin/organizations/{filtered_orgs[0]['id']}/logo"
        ).status_code
        == 200
    )

    # Admin event search/filters and details without leaking participant PII
    filtered_evs = client.get(
        "/api/admin/events",
        params={"search": "summit", "status": "published", "moderation": "normal"},
    ).json()
    assert len(filtered_evs) == 1
    assert filtered_evs[0]["public_available"] is True
    ev_detail = client.get(f"/api/admin/events/{eid}").json()
    assert ev_detail["registrations_count"] == 1
    assert "bob@example.com" not in json.dumps(ev_detail)

    # Admin takes down the event -> public access hidden + organizer cannot republish
    td = client.post(f"/api/admin/events/{eid}/takedown")
    assert td.status_code == 200
    assert td.json()["status"] == "taken_down"
    assert td.json()["public_available"] is False
    assert (
        len(client.get("/api/admin/events", params={"moderation": "taken_down"}).json())
        == 1
    )
    assert client.get(f"/api/public/events/{slug}").status_code == 404
    assert client.post(f"/api/events/{eid}/publish").status_code == 403

    # Admin restores the event -> organizer can republish
    rst = client.post(f"/api/admin/events/{eid}/restore")
    assert rst.status_code == 200
    assert client.post(f"/api/events/{eid}/publish").status_code == 200
    assert client.get(f"/api/public/events/{slug}").status_code == 200

    # Admin deactivates organization -> existing org session is immediately invalidated & public event hidden
    org_id = client.get("/api/admin/organizations").json()[0]["id"]
    deact = client.post(f"/api/admin/organizations/{org_id}/deactivate")
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False

    assert client.get("/api/auth/me").status_code == 401
    assert client.get(f"/api/events/{eid}/participants").status_code == 401
    assert client.get(f"/api/public/events/{slug}").status_code == 404
    assert (
        client.post(
            "/api/auth/login", json={"email": "owner@example.com", "password": org1_pw}
        ).status_code
        == 403
    )

    # Reactivating organization restores login and public visibility
    react = client.post(f"/api/admin/organizations/{org_id}/activate")
    assert react.status_code == 200
    assert client.get(f"/api/public/events/{slug}").status_code == 200
    assert (
        client.post(
            "/api/auth/login", json={"email": "owner@example.com", "password": org1_pw}
        ).status_code
        == 200
    )
    assert (
        client.get(f"/api/events/{eid}/participants/{pid}").json()["registration_id"]
        == reg_id
    )
