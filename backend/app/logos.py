from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

UPLOADS_DIR = Path(__file__).resolve().parents[1] / "uploads"
LOGO_DIR = UPLOADS_DIR / "logos"
EVENT_MEDIA_DIR = UPLOADS_DIR / "events"
MAX_BYTES = 2 * 1024 * 1024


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
    dimensions = (1600, 900) if kind == "banner" else (512, 512)
    return save_image(upload, EVENT_MEDIA_DIR, dimensions, kind, prefix=prefix)
