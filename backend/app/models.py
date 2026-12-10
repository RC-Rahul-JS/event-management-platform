from datetime import UTC, date, datetime, time

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Time,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


def utc_now_naive() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254), unique=True)
    phone: Mapped[str] = mapped_column(String(32))
    password_hash: Mapped[str] = mapped_column(String(255))
    logo: Mapped[str] = mapped_column(String(64))
    description: Mapped[str] = mapped_column(String(2000))
    session_version: Mapped[int] = mapped_column(default=0, server_default="0")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")


class Admin(Base):
    __tablename__ = "admins"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    session_version: Mapped[int] = mapped_column(default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=utc_now_naive, server_default=func.now()
    )


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        Index("idx_events_org_date", "organization_id", "event_date", "start_time"),
        Index("idx_events_org_status", "organization_id", "status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE")
    )
    name: Mapped[str] = mapped_column(String(160))
    slug: Mapped[str] = mapped_column(String(180), unique=True)
    description: Mapped[str] = mapped_column(String(4000))
    category: Mapped[str] = mapped_column(String(80))
    event_date: Mapped[date] = mapped_column(Date)
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)
    event_type: Mapped[str] = mapped_column(String(16))
    venue: Mapped[str | None] = mapped_column(String(255), default=None)
    online_event_url: Mapped[str | None] = mapped_column(String(500), default=None)
    promo_video_url: Mapped[str | None] = mapped_column(String(500), default=None)
    organizer_name: Mapped[str] = mapped_column(String(120))
    contact_email: Mapped[str] = mapped_column(String(254))
    contact_phone: Mapped[str] = mapped_column(String(32))
    banner: Mapped[str | None] = mapped_column(String(64), default=None)
    logo: Mapped[str | None] = mapped_column(String(64), default=None)
    gallery_images: Mapped[list | None] = mapped_column(JSON, default=None)
    status: Mapped[str] = mapped_column(
        String(20), default="draft", server_default="draft"
    )
    max_registrations: Mapped[int | None] = mapped_column(Integer, default=None)
    registration_start_at: Mapped[datetime | None] = mapped_column(
        DateTime, default=None
    )
    registration_end_at: Mapped[datetime | None] = mapped_column(DateTime, default=None)
    registration_closed: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0"
    )
    moderated_by_admin: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=utc_now_naive, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=utc_now_naive,
        onupdate=utc_now_naive,
        server_default=func.now(),
    )


class EventLandingPage(Base):
    __tablename__ = "event_landing_pages"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), unique=True
    )
    template: Mapped[str] = mapped_column(
        String(40), default="classic", server_default="classic"
    )
    heading: Mapped[str] = mapped_column(String(200))
    subheading: Mapped[str] = mapped_column(String(300), default="", server_default="")
    description: Mapped[str] = mapped_column(String(5000))
    highlights: Mapped[list] = mapped_column(JSON)
    banner: Mapped[str | None] = mapped_column(String(64), default=None)
    theme_settings: Mapped[dict] = mapped_column(JSON)
    sections: Mapped[list] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=utc_now_naive, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=utc_now_naive,
        onupdate=utc_now_naive,
        server_default=func.now(),
    )


class EventRegistrationForm(Base):
    __tablename__ = "event_registration_forms"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), unique=True
    )
    fields: Mapped[list] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=utc_now_naive, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=utc_now_naive,
        onupdate=utc_now_naive,
        server_default=func.now(),
    )


class TicketCategory(Base):
    __tablename__ = "ticket_categories"
    __table_args__ = (Index("idx_ticket_categories_event", "event_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(120))
    capacity: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=utc_now_naive, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=utc_now_naive,
        onupdate=utc_now_naive,
        server_default=func.now(),
    )


class Registration(Base):
    __tablename__ = "registrations"
    __table_args__ = (
        UniqueConstraint(
            "event_id", "idempotency_key", name="uq_registrations_event_idem"
        ),
        Index("idx_registrations_event_created", "event_id", "created_at"),
        Index("idx_registrations_category", "ticket_category_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    registration_id: Mapped[str] = mapped_column(String(32), unique=True)
    receipt_token: Mapped[str] = mapped_column(String(64), unique=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"))
    ticket_category_id: Mapped[int] = mapped_column(
        ForeignKey("ticket_categories.id", ondelete="CASCADE")
    )
    participant_name: Mapped[str | None] = mapped_column(String(160), default=None)
    participant_email: Mapped[str | None] = mapped_column(String(254), default=None)
    participant_phone: Mapped[str | None] = mapped_column(String(32), default=None)
    form_answers: Mapped[dict] = mapped_column(JSON)
    email_status: Mapped[str] = mapped_column(
        String(24), default="pending", server_default="pending"
    )
    email_error: Mapped[str | None] = mapped_column(String(500), default=None)
    idempotency_key: Mapped[str | None] = mapped_column(String(64), default=None)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=utc_now_naive, server_default=func.now()
    )
