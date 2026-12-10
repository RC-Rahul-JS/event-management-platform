import re

from fastapi import HTTPException


def validate_phone(phone: str) -> str:
    """Validate and normalize a phone number containing 7 to 15 digits."""
    cleaned = phone.strip()
    if (
        not re.fullmatch(r"\+?[0-9() .-]+", cleaned)
        or not 7 <= sum(c.isdigit() for c in cleaned) <= 15
    ):
        raise HTTPException(422, "Enter a phone number with 7 to 15 digits.")
    return cleaned
