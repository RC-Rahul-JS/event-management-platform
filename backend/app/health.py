from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ValidationError
from sqlalchemy.exc import SQLAlchemyError

from app.db import check_database

router = APIRouter(prefix="/api", tags=["health"])


class Health(BaseModel):
    status: str


@router.get("/health", response_model=Health)
def health():
    return Health(status="ok")


@router.get("/ready", response_model=Health)
def ready():
    try:
        check_database()
    except (SQLAlchemyError, ValidationError):
        raise HTTPException(503, "Database connection unavailable.") from None
    return Health(status="ready")
