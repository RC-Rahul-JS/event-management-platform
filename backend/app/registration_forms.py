import math
import re
from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import (
    BaseModel,
    Field,
    TypeAdapter,
    ValidationError,
    field_validator,
    model_validator,
)
from sqlalchemy import select

from app.auth import Current
from app.events import EventOut, event_to_out, require_owned_event
from app.models import EventRegistrationForm
from app.organizations import Database
from app.validation import validate_phone

router = APIRouter(prefix="/api", tags=["registration-forms"])

FIELD_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")
EMAIL_ADAPTER = TypeAdapter(str)
CHOICE_TYPES = {"dropdown", "radio", "checkbox"}
FIELD_TYPES = (
    "short_text",
    "long_text",
    "email",
    "phone",
    "number",
    "dropdown",
    "radio",
    "checkbox",
    "date",
    "file",
)
TEXT_RULE_TYPES = {"short_text", "long_text"}

DEFAULT_FIELDS = [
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
]


class FormFieldConfig(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    label: str = Field(min_length=1, max_length=120)
    type: Literal[
        "short_text",
        "long_text",
        "email",
        "phone",
        "number",
        "dropdown",
        "radio",
        "checkbox",
        "date",
        "file",
    ]
    required: bool = False
    options: list[str] = Field(default_factory=list, max_length=50)
    min_length: int | None = Field(default=None, ge=0, le=5000)
    max_length: int | None = Field(default=None, ge=1, le=5000)
    min_value: float | None = None
    max_value: float | None = None

    @field_validator("id")
    @classmethod
    def check_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not FIELD_ID_RE.fullmatch(cleaned):
            raise ValueError("Invalid field identifier.")
        return cleaned

    @field_validator("label")
    @classmethod
    def check_label(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field label is required.")
        return cleaned

    @field_validator("options")
    @classmethod
    def clean_options(cls, values: list[str]) -> list[str]:
        cleaned: list[str] = []
        seen: set[str] = set()
        for raw in values:
            item = str(raw or "").strip()
            if not item:
                continue
            if len(item) > 120:
                raise ValueError("Each option must be 120 characters or fewer.")
            key = item.lower()
            if key in seen:
                raise ValueError("Duplicate options are not allowed in a field.")
            seen.add(key)
            cleaned.append(item)
        return cleaned

    @model_validator(mode="after")
    def validate_rules(self):
        if self.type not in TEXT_RULE_TYPES:
            if self.min_length is not None or self.max_length is not None:
                raise ValueError(
                    "Length validation rules only apply to short text and long text fields."
                )
        elif (
            self.min_length is not None
            and self.max_length is not None
            and self.min_length > self.max_length
        ):
            raise ValueError("Minimum length cannot exceed maximum length.")

        if self.type != "number":
            if self.min_value is not None or self.max_value is not None:
                raise ValueError("Numeric min/max rules only apply to number fields.")
        else:
            for num in (self.min_value, self.max_value):
                if num is not None and not math.isfinite(num):
                    raise ValueError(
                        "Numeric validation bounds must be finite numbers."
                    )
            if (
                self.min_value is not None
                and self.max_value is not None
                and self.min_value > self.max_value
            ):
                raise ValueError("Minimum value cannot exceed maximum value.")
        return self


class RegistrationFormPayload(BaseModel):
    fields: list[FormFieldConfig] = Field(default_factory=list, max_length=50)


class RegistrationFormOut(BaseModel):
    event: EventOut
    saved: bool
    fields: list[FormFieldConfig]
    updated_at: datetime | None = None


def validate_registration_answers(
    fields: list[dict], answers: dict[str, object]
) -> dict[str, str]:
    """Validate participant answers against a saved form configuration."""
    errors: dict[str, str] = {}
    for field in fields:
        fid = field["id"]
        label = field["label"]
        ftype = field["type"]
        required = bool(field.get("required"))
        options = field.get("options") or []
        raw = answers.get(fid)

        if ftype == "file":
            has_file = isinstance(raw, dict) and bool(raw.get("storage_name"))
            if required and not has_file:
                errors[fid] = f"{label} is required."
            continue

        if ftype == "checkbox":
            selected = raw if isinstance(raw, list) else ([] if raw is None else [raw])
            cleaned_list = [str(v).strip() for v in selected if str(v).strip()]
            if required and not cleaned_list:
                errors[fid] = f"{label} is required."
                continue
            invalid = [v for v in cleaned_list if v not in options]
            if invalid:
                errors[fid] = f"Choose valid options for {label}."
            continue

        text_val = "" if raw is None else str(raw).strip()
        if not text_val:
            if required:
                errors[fid] = f"{label} is required."
            continue

        if ftype in TEXT_RULE_TYPES:
            min_len = field.get("min_length")
            max_len = field.get("max_length")
            if min_len is not None and len(text_val) < int(min_len):
                errors[fid] = f"{label} must be at least {int(min_len)} characters."
            elif max_len is not None and len(text_val) > int(max_len):
                errors[fid] = f"{label} must be {int(max_len)} characters or fewer."
        elif ftype == "email":
            if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", text_val):
                errors[fid] = f"Enter a valid email address for {label}."
        elif ftype == "phone":
            try:
                validate_phone(text_val)
            except HTTPException:
                errors[fid] = "Enter a phone number with 7 to 15 digits."
        elif ftype == "number":
            try:
                num = float(text_val)
                if not math.isfinite(num):
                    raise ValueError
            except ValueError:
                errors[fid] = f"Enter a valid number for {label}."
            else:
                min_val = field.get("min_value")
                max_val = field.get("max_value")
                if min_val is not None and num < float(min_val):
                    errors[fid] = f"{label} must be at least {min_val:g}."
                elif max_val is not None and num > float(max_val):
                    errors[fid] = f"{label} must be {max_val:g} or less."
        elif ftype == "date":
            try:
                date.fromisoformat(text_val)
            except ValueError:
                errors[fid] = f"Enter a valid date (YYYY-MM-DD) for {label}."
        elif ftype in {"dropdown", "radio"} and text_val not in options:
            errors[fid] = f"Select a valid option for {label}."

    return errors


@router.get("/events/{event_id}/registration-form", response_model=RegistrationFormOut)
def get_registration_form(event_id: int, org: Current, db: Database):
    event = require_owned_event(db, org.id, event_id)
    form = db.scalar(
        select(EventRegistrationForm).where(EventRegistrationForm.event_id == event.id)
    )
    if not form:
        return RegistrationFormOut(
            event=event_to_out(event),
            saved=False,
            fields=[FormFieldConfig(**item) for item in DEFAULT_FIELDS],
            updated_at=None,
        )
    return RegistrationFormOut(
        event=event_to_out(event),
        saved=True,
        fields=[FormFieldConfig(**item) for item in (form.fields or [])],
        updated_at=form.updated_at,
    )


@router.put("/events/{event_id}/registration-form", response_model=RegistrationFormOut)
def save_registration_form(
    event_id: int,
    body: RegistrationFormPayload,
    org: Current,
    db: Database,
):
    event = require_owned_event(db, org.id, event_id)
    seen_ids: set[str] = set()
    normalized: list[dict] = []
    for field in body.fields:
        if field.id in seen_ids:
            raise HTTPException(422, "Each form field must have a unique ID.")
        seen_ids.add(field.id)
        if field.type in CHOICE_TYPES and not field.options:
            raise HTTPException(422, f"Add at least one option for '{field.label}'.")
        options = field.options if field.type in CHOICE_TYPES else []
        try:
            validated = FormFieldConfig(
                id=field.id,
                label=field.label,
                type=field.type,
                required=field.required,
                options=options,
                min_length=field.min_length,
                max_length=field.max_length,
                min_value=field.min_value,
                max_value=field.max_value,
            )
        except ValidationError as exc:
            raise HTTPException(422, str(exc)) from None
        normalized.append(validated.model_dump())

    form = db.scalar(
        select(EventRegistrationForm).where(EventRegistrationForm.event_id == event.id)
    )
    if form:
        form.fields = normalized
    else:
        form = EventRegistrationForm(event_id=event.id, fields=normalized)
        db.add(form)
    db.commit()
    db.refresh(form)
    return RegistrationFormOut(
        event=event_to_out(event),
        saved=True,
        fields=[FormFieldConfig(**item) for item in form.fields],
        updated_at=form.updated_at,
    )
