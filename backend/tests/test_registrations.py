import secrets
import socket
import threading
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


def setup_published_event(client, email="host@example.com", max_reg=10, cap=10):
    password = secrets.token_urlsafe(18)
    assert (
        client.post(
            "/api/auth/register",
            data={
                "name": "Host Org",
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

    tomorrow = (date.today() + timedelta(days=3)).isoformat()
    ev = client.post(
        "/api/events",
        data={
            "name": "Annual Summit 2026",
            "description": "Developer event",
            "category": "Conference",
            "event_date": tomorrow,
            "start_time": "10:00",
            "end_time": "17:00",
            "event_type": "offline",
            "venue": "Auditorium A",
            "online_event_url": "",
            "organizer_name": "Host Org",
            "contact_email": email,
            "contact_phone": "+91 98765 43210",
        },
        files={"logo": ("evlogo.png", png_bytes(), "image/png")},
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

    form_fields = [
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
            "id": "tracks",
            "label": "Workshop Tracks",
            "type": "checkbox",
            "required": True,
            "options": ["AI", "Cloud", "Web"],
        },
    ]
    assert (
        client.put(
            f"/api/events/{eid}/registration-form", json={"fields": form_fields}
        ).status_code
        == 200
    )

    now = datetime.now().replace(microsecond=0)
    assert (
        client.put(
            f"/api/events/{eid}/registration-settings",
            json={
                "max_registrations": max_reg,
                "registration_start_at": (now - timedelta(hours=1)).isoformat(),
                "registration_end_at": (now + timedelta(days=2)).isoformat(),
            },
        ).status_code
        == 200
    )
    cat = client.post(
        f"/api/events/{eid}/tickets",
        json={"name": "General Admission", "capacity": cap},
    ).json()
    assert client.post(f"/api/events/{eid}/publish").status_code == 200
    return ev, cat


def start_local_smtp_capture():
    received = []
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.bind(("127.0.0.1", 0))
    srv.listen(5)
    port = srv.getsockname()[1]

    def handle():
        try:
            conn, _ = srv.accept()
            with conn:
                conn.sendall(b"220 localhost SimpleSMTP\r\n")
                buf = b""
                in_data = False
                data_lines = []
                while True:
                    chunk = conn.recv(4096)
                    if not chunk:
                        break
                    buf += chunk
                    while b"\r\n" in buf:
                        line, buf = buf.split(b"\r\n", 1)
                        if in_data:
                            if line == b".":
                                in_data = False
                                received.append(
                                    b"\r\n".join(data_lines).decode("utf-8", "replace")
                                )
                                conn.sendall(b"250 OK\r\n")
                            else:
                                data_lines.append(line)
                        else:
                            upper = line.upper()
                            if upper.startswith((b"EHLO", b"HELO")):
                                conn.sendall(b"250-localhost\r\n250 OK\r\n")
                            elif upper.startswith((b"MAIL FROM", b"RCPT TO")):
                                conn.sendall(b"250 OK\r\n")
                            elif upper == b"DATA":
                                in_data = True
                                conn.sendall(b"354 End data with <CR><LF>.<CR><LF>\r\n")
                            elif upper == b"QUIT":
                                conn.sendall(b"221 Bye\r\n")
                                return
                            else:
                                conn.sendall(b"250 OK\r\n")
        finally:
            srv.close()

    thread = threading.Thread(target=handle, daemon=True)
    thread.start()
    return port, received, thread


def test_public_registration_snapshot_qr_pdf_and_dashboard_counts(workspace):
    client, engine = workspace
    ev, cat = setup_published_event(client, max_reg=10, cap=5)
    slug = ev["slug"]

    anon = TestClient(
        app, base_url="https://testserver", headers={"X-EventFlow-Request": "1"}
    )

    payload = {
        "ticket_category_id": cat["id"],
        "submission_key": "attempt-abc-123",
        "answers": {
            "full_name": "Rahul Sharma",
            "email": "rahul@example.com",
            "phone": "+91 9876543210",
            "tracks": ["AI", "Cloud"],
        },
    }
    res = anon.post(f"/api/public/events/{slug}/register", json=payload)
    assert res.status_code == 201
    receipt = res.json()
    assert receipt["registration_id"].startswith("EF-")
    assert len(receipt["receipt_token"]) >= 32
    assert receipt["ticket_category_name"] == "General Admission"
    assert receipt["participant_name"] == "Rahul Sharma"
    # SMTP_HOST is blank -> must not falsely report sent
    assert receipt["email_status"] == "not_configured"

    # Retrying with same submission_key must be idempotent without eating another seat
    retry = anon.post(f"/api/public/events/{slug}/register", json=payload)
    assert retry.status_code == 200
    assert retry.json()["registration_id"] == receipt["registration_id"]

    # Receipt endpoint protects against predictable IDs/references
    assert (
        anon.get(f"/api/public/registrations/{receipt['registration_id']}").status_code
        == 404
    )
    fetched = anon.get(f"/api/public/registrations/{receipt['receipt_token']}")
    assert fetched.status_code == 200
    assert fetched.json()["registration_id"] == receipt["registration_id"]
    assert "participant_email" not in fetched.json()
    assert "participant_phone" not in fetched.json()

    # Downloadable QR PDF ticket returns valid PDF bytes
    pdf_res = anon.get(receipt["ticket_download_url"])
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content[:5] == b"%PDF-"

    # Remaining seats & organizer dashboard counts update from real saved DB rows
    pub_after = anon.get(f"/api/public/events/{slug}").json()
    assert pub_after["availability"]["total_registrations"] == 1
    assert pub_after["availability"]["event_remaining"] == 9
    assert pub_after["categories"][0]["registered_count"] == 1
    assert pub_after["categories"][0]["remaining"] == 4

    dash = client.get("/api/dashboard").json()
    assert dash["stats"]["total_registrations"] == 1
    assert len(dash["recent_registrations"]) == 1
    assert (
        dash["recent_registrations"][0]["registration_id"] == receipt["registration_id"]
    )
    assert dash["upcoming_events"][0]["registrations_count"] == 1

    # Organizer edits form label later -> historical snapshot remains intact in DB
    client.put(
        f"/api/events/{ev['id']}/registration-form",
        json={
            "fields": [
                {
                    "id": "email",
                    "label": "Work Email",
                    "type": "email",
                    "required": True,
                    "options": [],
                }
            ]
        },
    )
    with Session(engine) as db:
        saved_reg = db.scalar(
            select(Registration).where(
                Registration.registration_id == receipt["registration_id"]
            )
        )
        assert saved_reg.form_answers["answers"]["tracks"] == ["AI", "Cloud"]
        assert saved_reg.form_answers["fields"][0]["label"] == "Full Name"


def test_registration_validation_capacity_windows_and_locks(workspace):
    client, _ = workspace
    ev, cat = setup_published_event(client, max_reg=2, cap=1)
    slug = ev["slug"]
    eid = ev["id"]

    anon = TestClient(
        app, base_url="https://testserver", headers={"X-EventFlow-Request": "1"}
    )

    # Reject unknown field IDs and invalid inputs
    assert (
        anon.post(
            f"/api/public/events/{slug}/register",
            json={
                "ticket_category_id": cat["id"],
                "answers": {
                    "full_name": "A",
                    "email": "a@b.com",
                    "phone": "9876543210",
                    "tracks": ["AI"],
                    "hacked": "1",
                },
            },
        ).status_code
        == 422
    )
    assert (
        anon.post(
            f"/api/public/events/{slug}/register",
            json={
                "ticket_category_id": cat["id"],
                "answers": {
                    "full_name": "A",
                    "email": "bad-email",
                    "phone": "9876543210",
                    "tracks": ["AI"],
                },
            },
        ).status_code
        == 422
    )
    assert (
        anon.post(
            f"/api/public/events/{slug}/register",
            json={
                "ticket_category_id": 99999,
                "answers": {
                    "full_name": "A",
                    "email": "a@b.com",
                    "phone": "9876543210",
                    "tracks": ["AI"],
                },
            },
        ).status_code
        == 404
    )

    # Fill the single seat in category
    valid_body = {
        "ticket_category_id": cat["id"],
        "answers": {
            "full_name": "First Attendee",
            "email": "first@example.com",
            "phone": "9876543210",
            "tracks": ["Web"],
        },
    }
    assert (
        anon.post(f"/api/public/events/{slug}/register", json=valid_body).status_code
        == 201
    )

    # Second booking fails cleanly because category is full
    second = anon.post(f"/api/public/events/{slug}/register", json=valid_body)
    assert second.status_code == 409

    # Cannot delete category with registrations or shrink cap below count
    assert client.delete(f"/api/events/{eid}/tickets/{cat['id']}").status_code == 409
    assert (
        client.put(
            f"/api/events/{eid}/registration-settings",
            json={
                "max_registrations": 2,
                "registration_start_at": None,
                "registration_end_at": None,
            },
        ).status_code
        == 200
    )

    # Second category reaches event-wide cap (max_registrations=2)
    cat2 = client.post(
        f"/api/events/{eid}/tickets", json={"name": "VIP Pass", "capacity": 5}
    ).json()
    assert (
        anon.post(
            f"/api/public/events/{slug}/register",
            json={**valid_body, "ticket_category_id": cat2["id"]},
        ).status_code
        == 201
    )
    assert (
        anon.post(
            f"/api/public/events/{slug}/register",
            json={**valid_body, "ticket_category_id": cat2["id"]},
        ).status_code
        == 409
    )

    # Close registrations and unpublish both reject
    assert client.post(f"/api/events/{eid}/registration-close").status_code == 200
    assert (
        anon.post(
            f"/api/public/events/{slug}/register",
            json={**valid_body, "ticket_category_id": cat2["id"]},
        ).status_code
        == 409
    )
    assert client.post(f"/api/events/{eid}/unpublish").status_code == 200
    assert (
        anon.post(
            f"/api/public/events/{slug}/register",
            json={**valid_body, "ticket_category_id": cat2["id"]},
        ).status_code
        == 409
    )

    # Publishing without a required email field is rejected
    assert (
        client.put(
            f"/api/events/{eid}/registration-form",
            json={
                "fields": [
                    {
                        "id": "full_name",
                        "label": "Name",
                        "type": "short_text",
                        "required": True,
                        "options": [],
                    }
                ]
            },
        ).status_code
        == 200
    )
    no_email_pub = client.post(f"/api/events/{eid}/publish")
    assert no_email_pub.status_code == 422


def test_real_smtp_sandbox_delivery_and_failure_preservation(workspace, monkeypatch):
    client, _ = workspace
    ev, cat = setup_published_event(client, max_reg=10, cap=10)
    slug = ev["slug"]

    port, received, thread = start_local_smtp_capture()
    monkeypatch.setenv("SMTP_HOST", "127.0.0.1")
    monkeypatch.setenv("SMTP_PORT", str(port))
    monkeypatch.setenv("SMTP_USE_TLS", "false")
    monkeypatch.setenv("SMTP_USE_SSL", "false")

    anon = TestClient(
        app, base_url="https://testserver", headers={"X-EventFlow-Request": "1"}
    )
    res = anon.post(
        f"/api/public/events/{slug}/register",
        json={
            "ticket_category_id": cat["id"],
            "answers": {
                "full_name": "Mail Tester",
                "email": "mailtester@example.com",
                "phone": "9876543210",
                "tracks": ["AI"],
            },
        },
    )
    thread.join(timeout=3)
    assert res.status_code == 201
    body = res.json()
    assert body["email_status"] == "sent"
    assert len(received) == 1
    assert "Annual Summit 2026" in received[0]
    assert body["registration_id"] in received[0]
    assert "General Admission" in received[0]
    assert "Auditorium A" in received[0]

    # When SMTP delivery fails, registration still persists & email_status reports failed
    monkeypatch.setenv("SMTP_PORT", "1")
    res_fail = anon.post(
        f"/api/public/events/{slug}/register",
        json={
            "ticket_category_id": cat["id"],
            "answers": {
                "full_name": "Fallback Attendee",
                "email": "fallback@example.com",
                "phone": "9876543210",
                "tracks": ["Cloud"],
            },
        },
    )
    assert res_fail.status_code == 201
    assert res_fail.json()["email_status"] == "failed"
    assert client.get("/api/dashboard").json()["stats"]["total_registrations"] == 2
