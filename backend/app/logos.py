from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

UPLOADS_DIR = Path(__file__).resolve().parents[1] / "uploads"
LOGO_DIR = UPLOADS_DIR / "logos"
EVENT_MEDIA_DIR = UPLOADS_DIR / "events"
REGISTRATION_FILES_DIR = UPLOADS_DIR / "registrations"
MAX_BYTES = 2 * 1024 * 1024
MAX_REG_FILE_BYTES = 5 * 1024 * 1024
ALLOWED_REG_FILE_EXTENSIONS = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}


def save_image(
    upload: UploadFile,
    directory: Path,
    max_dimensions: tuple[int, int],
    label: str = "image",
    prefix: str = "",
) -> Path:
    """Validate, resize, convert to PNG, and store an uploaded image."""
    data = upload.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"Choose a {label} smaller than 2 MiB.")
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG"]) as source:
            if source.width * source.height > 4_000_000:
                raise HTTPException(
                    422, f"{label.capitalize()} exceeds four million pixels."
                )
            source.thumbnail(max_dimensions)
            image = source.convert("RGBA")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "Choose a valid PNG or JPEG image.") from None
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{prefix}{uuid4().hex}.png"
    try:
        image.save(path, format="PNG")
    except OSError:
        path.unlink(missing_ok=True)
        raise
    return path


def save_logo(upload: UploadFile) -> Path:
    return save_image(upload, LOGO_DIR, (512, 512), "logo")


def save_event_image(upload: UploadFile, kind: str, prefix: str = "") -> Path:
    dimensions = (1600, 900) if kind in {"banner", "gallery"} else (512, 512)
    return save_image(upload, EVENT_MEDIA_DIR, dimensions, kind, prefix=prefix)


def save_registration_file(upload: UploadFile, event_id: int) -> dict[str, object]:
    """Validate PDF/PNG/JPEG size, extension, MIME, and magic bytes; store privately."""
    raw_name = Path(upload.filename or "").name
    ext = Path(raw_name).suffix.lower()
    expected_mime = ALLOWED_REG_FILE_EXTENSIONS.get(ext)
    if not expected_mime:
        raise HTTPException(
            422, "Only PDF, PNG, and JPEG files are supported for form uploads."
        )

    content_type = (upload.content_type or "").split(";")[0].strip().lower()
    if content_type and content_type not in {
        expected_mime,
        "image/jpg" if expected_mime == "image/jpeg" else expected_mime,
    }:
        raise HTTPException(
            422, "Uploaded file MIME type does not match its file extension."
        )

    data = upload.file.read(MAX_REG_FILE_BYTES + 1)
    if not data:
        raise HTTPException(422, "Uploaded file is empty.")
    if len(data) > MAX_REG_FILE_BYTES:
        raise HTTPException(413, "Uploaded file must be 5 MiB or smaller.")

    if ext == ".pdf":
        if not data.startswith(b"%PDF-"):
            raise HTTPException(422, "Choose a valid PDF file.")
    else:
        try:
            with Image.open(BytesIO(data), formats=["PNG", "JPEG"]) as img:
                img.verify()
        except (
            UnidentifiedImageError,
            OSError,
            ValueError,
            Image.DecompressionBombError,
        ):
            raise HTTPException(422, "Choose a valid PNG or JPEG image.") from None

    REGISTRATION_FILES_DIR.mkdir(parents=True, exist_ok=True)
    safe_ext = ".jpg" if ext == ".jpeg" else ext
    storage_name = f"ev{event_id}_{uuid4().hex}{safe_ext}"
    path = REGISTRATION_FILES_DIR / storage_name
    try:
        path.write_bytes(data)
    except OSError:
        path.unlink(missing_ok=True)
        raise

    return {
        "storage_name": storage_name,
        "original_name": raw_name[:120] or f"upload{safe_ext}",
        "content_type": expected_mime,
        "size": len(data),
    }
