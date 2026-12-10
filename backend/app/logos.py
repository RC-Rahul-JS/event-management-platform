from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

LOGO_DIR = Path(__file__).resolve().parents[1] / "uploads" / "logos"
MAX_BYTES = 2 * 1024 * 1024


def save_logo(upload: UploadFile) -> Path:
    data = upload.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Choose a logo smaller than 2 MiB.")
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG"]) as source:
            if source.width * source.height > 4_000_000:
                raise HTTPException(422, "Logo exceeds four million pixels.")
            source.thumbnail((512, 512))
            image = source.convert("RGBA")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "Choose a valid PNG or JPEG image.") from None
    LOGO_DIR.mkdir(parents=True, exist_ok=True)
    path = LOGO_DIR / f"{uuid4().hex}.png"
    try:
        image.save(path, format="PNG")
    except OSError:
        path.unlink(missing_ok=True)
        raise
    return path
