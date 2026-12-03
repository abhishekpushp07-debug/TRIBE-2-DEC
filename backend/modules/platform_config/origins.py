"""The one canonical web-origin allowlist (REQ-29). CORS and the identity Origin/CSRF check both read it, and it
has no second copy anywhere.

- **Production origins:** `https://billpe.ai`, `https://www.billpe.ai`, `https://tribe-campus.emergent.host`.
  They are fixed here, by REQ-29.
- **Preview origins:** used only when the backend is positively identified as preview, by the canonical
  `platform_flags.guard.environment()`.
  - **The backend's origins:** `APP_URL`, and `EXPO_PUBLIC_BACKEND_URL` (the public host the app calls). The
    React frontend is served on those hosts too.
  - **The Expo web origin:** `EXPO_PACKAGER_PROXY_URL`.
  - **Where the values come from:** the platform's own values, read from the environment or else from
    `mobile/.env`, their canonical home. They are never copied.
- **Unknown environment:** only the production origins.
- **Never `*`:** credentials are allowed, so a wildcard is impossible by construction, and `allowed_origins()`
  refuses one.
"""
from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values

PRODUCTION_WEB_ORIGINS: tuple[str, ...] = ("https://billpe.ai", "https://www.billpe.ai", "https://tribe-campus.emergent.host")
MOBILE_ENV = Path(__file__).resolve().parents[3] / "mobile" / ".env"


def origin_of(url: str | None) -> str | None:
    """`scheme://host[:port]`, lower-case, https only; None for anything else."""
    if not url:
        return None
    u = urlsplit(url.strip())
    if u.scheme != "https" or not u.hostname or "*" in u.netloc:
        return None
    return f"https://{u.netloc.lower()}"


@lru_cache(maxsize=1)
def _mobile_env() -> dict:
    return dotenv_values(MOBILE_ENV) if MOBILE_ENV.exists() else {}


def _platform_value(name: str) -> str | None:
    return os.environ.get(name) or _mobile_env().get(name)


def preview_origins() -> tuple[str, ...]:
    from modules.platform_flags.guard import environment  # noqa: PLC0415 - the one canonical detection
    if environment() != "preview":
        return ()
    found = (origin_of(os.environ.get("APP_URL")), origin_of(_platform_value("EXPO_PUBLIC_BACKEND_URL")),
             origin_of(_platform_value("EXPO_PACKAGER_PROXY_URL")))
    return tuple(o for o in found if o)


def allowed_origins() -> tuple[str, ...]:
    out = tuple(dict.fromkeys(PRODUCTION_WEB_ORIGINS + preview_origins()))
    if any("*" in o for o in out):  # unreachable by construction; refuses rather than widen credentials
        raise RuntimeError("wildcard origin in the credentialed allowlist")
    return out


def is_allowed(origin: str | None) -> bool:
    return origin is not None and origin.rstrip("/").lower() in allowed_origins()
