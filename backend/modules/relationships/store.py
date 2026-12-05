"""Blocks (Tribe 18 P1, CS-022; REQ-101..105; D-63). One document per unordered pair in `relationships_blocks`.

- `_id` is an opaque `blk_` ID derived from the pair, so the pair can only ever have one document.
- `by`: the members who blocked, each `{account, at}`. A pair is blocked while `by` is not empty, in both
  directions. Only a member in `by` can take themself out (unblock); the other side cannot see or change it.
- `rev` counts every change, and each change appends `policy.relationship_changed` (IDs only: the pair's ID and its
  rev) to the document's own `pending_events`, in the same write (the T13 outbox). The relay moves it.
- After the write, both profiles' `policy_epoch` is bumped (profile's own write), so cached cards are never reused.
- Blocking never deletes the other person's data, and unblock restores normal policy.
"""
from __future__ import annotations

import hashlib
import os
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import DuplicateKeyError

from modules.platform_events.producer import with_event

BLOCKS = "relationships_blocks"
EVENT = "policy.relationship_changed"
_B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
_client = None


def db():
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=2000, tz_aware=True)
    return _client[os.environ.get("RELATIONSHIPS_DB_NAME") or os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]]


def pair_id(a: str, b: str) -> str:
    """The pair's opaque ID: the same for (a, b) and (b, a), and it says nothing about either account."""
    n = int.from_bytes(hashlib.sha256("|".join(sorted((a, b))).encode()).digest()[:17], "big")
    return "blk_" + "".join(_B32[(n >> (5 * i)) & 31] for i in range(25, -1, -1))


def _now():
    return datetime.now(timezone.utc)


async def blocked(d, a: str, b: str) -> bool:
    """Either one blocked the other (the provider's one fact lookup)."""
    return await d[BLOCKS].find_one({"_id": pair_id(a, b), "by.0": {"$exists": True}}, {"_id": 1}) is not None


async def _write(d, pid: str, doc: dict | None, by: list, pair: list) -> bool:
    """A compare-and-set on `rev` (an upsert for a pair's first block). False: another write won; re-read."""
    pipeline = await with_event(d, {"$set": {"by": by, "pair": pair, "updated_at": _now()}, "$inc": {"rev": 1}},
                                EVENT, pid, "rev")
    flt = {"_id": pid, "rev": doc["rev"]} if doc else {"_id": pid}
    try:
        r = await d[BLOCKS].update_one(flt, pipeline, upsert=doc is None)
    except DuplicateKeyError:
        return False
    return r.matched_count == 1 or r.upserted_id is not None


async def block(d, actor: str, other: str) -> bool:
    """Idempotent. True when this call added the actor's block (False: it was already there)."""
    pid, pair = pair_id(actor, other), sorted((actor, other))
    for _ in range(5):
        doc = await d[BLOCKS].find_one({"_id": pid}, {"pending_events": 0})
        by = list((doc or {}).get("by") or [])
        if any(x["account"] == actor for x in by):
            return False
        if await _write(d, pid, doc, [*by, {"account": actor, "at": _now()}], pair):
            return True
    raise RuntimeError("block: too much contention on one pair")


async def unblock(d, actor: str, other: str) -> bool:
    """Only an initiator can unblock themself. False: the actor has no block on this pair (the caller answers 404)."""
    pid = pair_id(actor, other)
    for _ in range(5):
        doc = await d[BLOCKS].find_one({"_id": pid}, {"pending_events": 0})
        by = list((doc or {}).get("by") or [])
        if not any(x["account"] == actor for x in by):
            return False
        if await _write(d, pid, doc, [x for x in by if x["account"] != actor], doc["pair"]):
            return True
    raise RuntimeError("unblock: too much contention on one pair")


async def mine(d, actor: str, after: str | None, limit: int) -> list[dict]:
    """The pairs the actor blocked, by `_id` (opaque, stable). Never the pairs where only the other side blocked."""
    flt: dict = {"by.account": actor}
    if after:
        flt["_id"] = {"$gt": after}
    out = []
    async for doc in d[BLOCKS].find(flt, {"pair": 1, "by": 1}).sort("_id", 1).limit(limit):
        other = next(a for a in doc["pair"] if a != actor)
        at = next(x["at"] for x in doc["by"] if x["account"] == actor)
        out.append({"id": doc["_id"], "other": other, "at": at})
    return out
