from io import BytesIO

import qrcode
from fpdf import FPDF

from app import logos
from app.models import Event, Registration, TicketCategory


def _latin1(value: str | None) -> str:
    return (value or "").encode("latin-1", "replace").decode("latin-1")


def build_ticket_pdf(
    event: Event,
    category: TicketCategory,
    registration: Registration,
) -> bytes:
    """Generate a PDF event ticket with EventFlow branding and an opaque QR code.

    Only the non-PII registration reference is encoded in the QR code so emails
    and phone numbers never leak through QR scanning.
    """
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(f"EVENTFLOW:{registration.registration_id}")
    qr.make(fit=True)
    qr_img = qr.make_image(fill_color="#0B172A", back_color="#FFFFFF").convert("RGB")
    qr_buf = BytesIO()
    qr_img.save(qr_buf, format="PNG")
    qr_buf.seek(0)

    pdf = FPDF(orientation="L", unit="mm", format="A5")
    pdf.set_auto_page_break(False)
    pdf.add_page()

    # Outer card & dark navy top header bar
    pdf.set_fill_color(248, 250, 252)
    pdf.rect(0, 0, 210, 148, "F")

    pdf.set_fill_color(255, 255, 255)
    pdf.set_draw_color(226, 232, 240)
    pdf.rect(10, 10, 190, 128, "FD")

    pdf.set_fill_color(11, 23, 42)
    pdf.rect(10, 10, 190, 32, "F")

    # Optional event logo inside header
    text_x = 18
    if event.logo:
        logo_path = logos.EVENT_MEDIA_DIR / event.logo
        if logo_path.is_file():
            pdf.set_fill_color(255, 255, 255)
            pdf.rect(16, 15, 20, 20, "F")
            pdf.image(str(logo_path), x=17, y=16, w=18, h=18)
            text_x = 42

    pdf.set_xy(text_x, 15)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_text_color(45, 212, 191)
    pdf.cell(100, 5, "EVENTFLOW  |  FREE REGISTRATION TICKET")

    pdf.set_xy(text_x, 22)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(112, 8, _latin1(event.name[:54]))

    # Free badge on top-right
    pdf.set_fill_color(13, 148, 136)
    pdf.rect(162, 17, 30, 10, "F")
    pdf.set_xy(162, 19)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(30, 6, "FREE PASS", align="C")

    # Left detail columns
    pdf.set_text_color(15, 23, 42)
    rows: list[tuple[str, str]] = [
        ("REGISTRATION REFERENCE", registration.registration_id),
        ("TICKET CATEGORY", f"{category.name} (Free)"),
    ]
    if registration.participant_name:
        rows.append(("PARTICIPANT", registration.participant_name))

    date_str = (
        f"{event.event_date.isoformat()}  |  "
        f"{event.start_time.strftime('%H:%M')} - {event.end_time.strftime('%H:%M')}"
    )
    rows.append(("DATE & TIME", date_str))
    venue_text = (
        f"Online Event ({event.online_event_url})"
        if event.event_type == "online" and event.online_event_url
        else ("Online Event" if event.event_type == "online" else event.venue or "TBA")
    )
    rows.append(("VENUE", venue_text[:65]))

    y = 50
    for label, val in rows:
        pdf.set_xy(18, y)
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(118, 4, _latin1(label))

        pdf.set_xy(18, y + 4.5)
        pdf.set_font("Helvetica", "B", 11)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(118, 6, _latin1(val))
        y += 15.5

    # QR panel on the right
    pdf.set_draw_color(226, 232, 240)
    pdf.set_fill_color(248, 250, 252)
    pdf.rect(144, 49, 48, 72, "FD")
    pdf.image(qr_buf, x=149, y=54, w=38, h=38)

    pdf.set_xy(144, 96)
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(48, 5, "SCAN REFERENCE", align="C")

    pdf.set_xy(144, 102)
    pdf.set_font("Courier", "B", 9)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(48, 5, _latin1(registration.registration_id), align="C")

    pdf.set_xy(144, 110)
    pdf.set_font("Helvetica", "", 7)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(48, 5, "Present at check-in", align="C")

    return bytes(pdf.output())
