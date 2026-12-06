"""Single-use probe tokens (REQ-22).

Format: `pt1.<run-suffix>.<secret>`. The token names its own throwaway database `tribe_probe_<run-suffix>`;
only SHA-256(secret) is stored there, with `expires_at` (TTL at most 5 minutes) and `used_at`.
Consumption is one atomic `find_one_and_update`, so a token works once. A token for a database that does not
exist matches nothing and creates nothing, so deployed copies are inert.
"""
from __future__ import annotations

import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone

from .common import PROBE_DB_PREFIX, probe_db_name

MAX_TTL_S = 300
COLLECTION = "probe_tokens"
_TOKEN_RE = re.compile(r"pt1\.([a-z0-9_]{1,48})\.([A-Za-z0-9_-]{43})")


def _digest(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()


def mint(sync_db, ttl_s: int = MAX_TTL_S, *, expires_at: datetime | None = None) -> str:
    """Mint a token in the given probe database (pymongo, sync). `expires_at` lets tests mint expired tokens."""
    probe_db_name(sync_db.name)
    if ttl_s > MAX_TTL_S or ttl_s <= 0:
        raise ValueError("probe token TTL must be 1..300 s")
    secret = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    sync_db[COLLECTION].insert_one({"_id": _digest(secret), "created_at": now,
                                    "expires_at": expires_at or now + timedelta(seconds=ttl_s), "used_at": None})
    return f"pt1.{sync_db.name.removeprefix(PROBE_DB_PREFIX)}.{secret}"


def db_name_of(token: str | None) -> str | None:
    m = _TOKEN_RE.fullmatch(token or "")
    return PROBE_DB_PREFIX + m.group(1) if m else None


async def consume(motor_client, token: str | None) -> str | None:
    """Return the probe database name if the token is fresh and unused (and mark it used), else None."""
    m = _TOKEN_RE.fullmatch(token or "")
    if not m:
        return None
    name = PROBE_DB_PREFIX + m.group(1)
    now = datetime.now(timezone.utc)
    doc = await motor_client[name][COLLECTION].find_one_and_update(
        {"_id": _digest(m.group(2)), "used_at": None, "expires_at": {"$gt": now}},
        {"$set": {"used_at": now}})
    return name if doc else None
