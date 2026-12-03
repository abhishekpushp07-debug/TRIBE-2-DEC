"""Ed25519 signing of the /flags payload (decision 0007). The key value is never logged or returned.

- **Key source:** `FLAGS_SIGNING_KEY` in the environment always wins.
- **Preview fallback:** the gitignored `backend/flags_signing.preview.env`, loaded only when the backend is positively
  identified as preview by the canonical detection (`platform_flags.guard.environment() == "preview"`).
  - Production and unknown never load it (REQ-27). A deploy copies gitignored files into the image, so "the file is
    absent in production" cannot be relied on.
- **No key:** the payload is served unsigned (`"signed": false`), which clients treat as a failed fetch.
"""
from __future__ import annotations

import base64
import os
from functools import lru_cache
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from dotenv import dotenv_values

KEY_NAME, KID_NAME = "FLAGS_SIGNING_KEY", "FLAGS_SIGNING_KID"
PREVIEW_FILE = Path(__file__).resolve().parents[2] / "flags_signing.preview.env"


def _positively_preview() -> bool:
    from .guard import environment  # noqa: PLC0415 - the one canonical environment detection
    return environment() == "preview"


@lru_cache(maxsize=1)
def _key() -> tuple[str, Ed25519PrivateKey] | None:
    src = {KEY_NAME: os.environ.get(KEY_NAME), KID_NAME: os.environ.get(KID_NAME)}
    if not src[KEY_NAME] and _positively_preview() and PREVIEW_FILE.exists():
        src = dotenv_values(PREVIEW_FILE)
    seed = src.get(KEY_NAME)
    if not seed:
        return None
    try:
        return (src.get(KID_NAME) or "preview-1"), Ed25519PrivateKey.from_private_bytes(base64.b64decode(seed))
    except Exception:  # noqa: BLE001 - a malformed key means unsigned, never a crash
        return None


def sign(payload: str) -> dict:
    k = _key()
    if k is None:
        return {"signed": False, "alg": None, "kid": None, "payload": payload, "signature": None}
    kid, sk = k
    sig = base64.b64encode(sk.sign(payload.encode("utf-8"))).decode()
    return {"signed": True, "alg": "Ed25519", "kid": kid, "payload": payload, "signature": sig}


def public_key_b64() -> str | None:
    k = _key()
    if k is None:
        return None
    from cryptography.hazmat.primitives import serialization  # noqa: PLC0415
    raw = k[1].public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    return base64.b64encode(raw).decode()
