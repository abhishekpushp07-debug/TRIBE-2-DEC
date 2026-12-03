"""Provider credentials with overlap rotation (Tribe 7 P3, CS-231, REQ-7/REQ-8).

Values come from the environment. Only variable NAMES are ever printed, recorded or returned. For a provider whose
`credential_env` is (CURRENT, NEXT, OVERLAP_UNTIL):
- with no NEXT, CURRENT is accepted;
- with NEXT and OVERLAP_UNTIL (ISO 8601 UTC) in the future, both CURRENT and NEXT are accepted;
- once OVERLAP_UNTIL has passed, only NEXT is accepted, and the old one is refused. The operator then promotes NEXT
  to CURRENT at leisure.

At startup, `check_all()` validates every configured credential. An invalid one marks the provider degraded: it is not
usable, so its flag is effectively off for new work. The process starts normally, because the check never raises.
"""
from __future__ import annotations

import logging
import os
import re
from datetime import datetime

from . import state
from .registry import BY_KEY, PROVIDERS

log = logging.getLogger("integrations.credentials")
SHAPE = re.compile(r"^[\x21-\x7e]{32,512}$")  # printable, no spaces, 32..512 characters


def _env(name: str) -> str | None:
    v = os.environ.get(name)
    return v.strip() if v and v.strip() else None


def _until(name: str) -> datetime:
    t = datetime.fromisoformat(_env(name).replace("Z", "+00:00"))
    if t.tzinfo is None:
        raise ValueError("naive time")
    return t


def accepted_secrets(key: str, now: datetime) -> list[bytes]:
    names = BY_KEY[key].credential_env
    if not names or key in state.DEGRADED:
        return []
    current, nxt = _env(names[0]), _env(names[1]) if len(names) > 1 else None
    if nxt:
        try:
            in_overlap = now < _until(names[2])
        except (TypeError, ValueError, IndexError, AttributeError):
            return []  # a next credential without a valid overlap end is not trusted (startup marks it degraded)
        return [s.encode() for s in ([current, nxt] if in_overlap else [nxt]) if s]
    return [current.encode()] if current else []


def problems(key: str) -> list[str]:
    """Why the provider's configured credentials are invalid, naming variables only."""
    names = BY_KEY[key].credential_env
    out = [f"{n} is malformed" for n in names[:2] if _env(n) is not None and not SHAPE.match(_env(n))]
    if len(names) > 2 and _env(names[1]):
        try:
            _until(names[2])
        except (TypeError, ValueError, AttributeError):
            out.append(f"{names[1]} needs a valid {names[2]} (ISO 8601 UTC)")
    return out


def check_all() -> dict[str, str]:
    """Startup check (REQ-8). Never raises."""
    state.DEGRADED.clear()
    for p in PROVIDERS:
        try:
            bad = problems(p.key)
        except Exception as e:  # noqa: BLE001 - startup never crashes on a provider
            bad = [f"credential check failed: {type(e).__name__}"]
        if bad:
            state.DEGRADED[p.key] = "; ".join(bad)
            log.warning("provider %s degraded: %s", p.key, state.DEGRADED[p.key])
    return dict(state.DEGRADED)


async def startup_check() -> None:
    check_all()
