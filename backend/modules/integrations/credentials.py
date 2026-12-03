"""Provider credentials (Tribe 7 P2/P3). Values come from the environment; only variable NAMES are ever printed or
recorded. In P2 a provider has one current signing secret."""
from __future__ import annotations

import os
from datetime import datetime

from .registry import BY_KEY


def _env(name: str) -> str | None:
    v = os.environ.get(name)
    return v.strip() if v and v.strip() else None


def accepted_secrets(key: str, now: datetime) -> list[bytes]:
    names = BY_KEY[key].credential_env
    current = _env(names[0]) if names else None
    return [current.encode()] if current else []
