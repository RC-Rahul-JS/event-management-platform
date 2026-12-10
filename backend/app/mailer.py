import html
import smtplib
from email.message import EmailMessage

from app.config import Settings
from app.models import Event, Registration, TicketCategory


def send_confirmation_email(
    event: Event,
    category: TicketCategory,
    registration: Registration,
) -> tuple[str, str | None]:
    """Send registration confirmation email via configured SMTP provider or sandbox.

    Never raises on delivery errors so committed participant registrations remain
    preserved and email_status reports actual delivery state accurately.
    """
    if not registration.participant_email:
        return "failed", "No recipient email address was collected."

    settings = Settings()
    host = settings.smtp_host.strip()
    if not host:
        return "not_configured", "Email delivery is not configured on the server."

    event_time = (
        f"{event.event_date.isoformat()} · "
        f"{event.start_time.strftime('%H:%M')}–{event.end_time.strftime('%H:%M')}"
    )
    location_label = (
        f"Online Event ({event.online_event_url})"
        if event.event_type == "online" and event.online_event_url
        else ("Online Event" if event.event_type == "online" else event.venue or "TBA")
    )
    greeting = (
        f"Hi {registration.participant_name},"
        if registration.participant_name
        else "Hello,"
    )

    msg = EmailMessage()
    msg["Subject"] = (
        f"Registration Confirmed: {event.name} ({registration.registration_id})"
    )
    msg["From"] = settings.smtp_from_email.strip() or "noreply@eventflow.local"
    msg["To"] = registration.participant_email

    text_body = (
        f"{greeting}\n\n"
        f"Your free registration for {event.name} is confirmed.\n\n"
        f"Registration Reference: {registration.registration_id}\n"
        f"Ticket Category: {category.name} (Free)\n"
        f"Date & Time: {event_time}\n"
        f"Venue / Access: {location_label}\n\n"
        "Keep this reference handy for the event. Thank you for registering with EventFlow."
    )
    html_body = (
        '<!doctype html><html><body style="font-family:Arial,sans-serif;color:#0F172A;background:#F8FAFC;padding:24px;">'
        '<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">'
        '<div style="background:#0B172A;color:#FFFFFF;padding:18px 24px;">'
        '<p style="margin:0;font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#2DD4BF;font-weight:bold;">EventFlow</p>'
        f'<h1 style="margin:6px 0 0;font-size:20px;">{html.escape(event.name)}</h1>'
        "</div>"
        '<div style="padding:24px;">'
        f'<p style="margin:0 0 12px;font-size:14px;">{html.escape(greeting)}</p>'
        '<p style="margin:0 0 18px;font-size:14px;color:#334155;">Your registration is confirmed. Here are your ticket details:</p>'
        '<table style="width:100%;border-collapse:collapse;font-size:13px;">'
        f'<tr><td style="padding:8px 0;color:#64748B;">Reference</td><td style="padding:8px 0;font-weight:bold;text-align:right;">{html.escape(registration.registration_id)}</td></tr>'
        f'<tr><td style="padding:8px 0;color:#64748B;">Ticket Category</td><td style="padding:8px 0;font-weight:bold;text-align:right;">{html.escape(category.name)} (Free)</td></tr>'
        f'<tr><td style="padding:8px 0;color:#64748B;">Date &amp; Time</td><td style="padding:8px 0;font-weight:bold;text-align:right;">{html.escape(event_time)}</td></tr>'
        f'<tr><td style="padding:8px 0;color:#64748B;">Venue / Access</td><td style="padding:8px 0;font-weight:bold;text-align:right;">{html.escape(location_label)}</td></tr>'
        "</table></div></div></body></html>"
    )
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    try:
        if settings.smtp_use_ssl:
            with smtplib.SMTP_SSL(host, settings.smtp_port, timeout=10) as client:
                if settings.smtp_user:
                    client.login(
                        settings.smtp_user, settings.smtp_password.get_secret_value()
                    )
                client.send_message(msg)
        else:
            with smtplib.SMTP(host, settings.smtp_port, timeout=10) as client:
                if settings.smtp_use_tls:
                    client.starttls()
                if settings.smtp_user:
                    client.login(
                        settings.smtp_user, settings.smtp_password.get_secret_value()
                    )
                client.send_message(msg)
        return "sent", None
    except (OSError, smtplib.SMTPException):
        return "failed", "Unable to deliver confirmation email via SMTP."
