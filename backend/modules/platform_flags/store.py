"""Flag storage and the short-TTL snapshot cache (P2/P3).

Collections (in FLAGS_DB_NAME, else DB_NAME): flags_rules, flags_emergency, flags_audit (append-only), flags_meta
(the epoch). Each process re-reads the epoch at most every EPOCH_TTL seconds and reloads its snapshot when the epoch
moved, so a change made by any instance reaches every worker and instance within about one second.
A failed load is never served as "no rules": evaluation then sees an error snapshot and everything is off.
"""
from __future__ import annotations

import os
import time

from motor.motor_asyncio import AsyncIOMotorClient

EPOCH_TTL = 1.0
FULL_RELOAD = 5.0
_client: AsyncIOMotorClient | None = None
_cache: dict = {"snap": None, "epoch": None, "checked": 0.0, "loaded": 0.0}


class SnapshotUnavailable(RuntimeError):
    pass


def db_name() -> str:
    return os.environ.get("FLAGS_DB_NAME") or os.environ["DB_NAME"]


def db():
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=2000, tz_aware=True)
    return _client[db_name()]


def reset_cache() -> None:
    _cache.update(snap=None, epoch=None, checked=0.0, loaded=0.0)


async def _load(d) -> dict:
    rules = [r async for r in d.flags_rules.find({}, {"_id": 0})]
    emergency = [e async for e in d.flags_emergency.find({"active": True}, {"_id": 0})]
    return {"rules": rules, "emergency": emergency}


async def snapshot() -> dict:
    now = time.monotonic()
    if _cache["snap"] is not None and now - _cache["checked"] < EPOCH_TTL:
        return _cache["snap"]
    try:
        d = db()
        meta = await d.flags_meta.find_one({"_id": "epoch"})
        epoch = meta["n"] if meta else 0
        if _cache["snap"] is None or epoch != _cache["epoch"] or now - _cache["loaded"] > FULL_RELOAD:
            _cache.update(snap=await _load(d), epoch=epoch, loaded=now)
        _cache["checked"] = now
        return _cache["snap"]
    except Exception as e:  # noqa: BLE001
        reset_cache()
        raise SnapshotUnavailable(type(e).__name__) from None
