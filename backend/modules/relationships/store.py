"""Blocks (Tribe 18 P1, CS-022; REQ-101..105; D-63). One document per unordered pair in `relationships_blocks`.

- `_id` is an opaque `blk_` ID derived from the pair, so the pair can only ever have one document.
- `by`: the members who blocked, each `{account, at}`. A pair is blocked while `by` is not empty, in both
  directions. Only a member in `by` can take themself out (unblock); the other side cannot see or change it.
- `rev` counts every change, and each change appends `policy.relationship_changed` (IDs only: the pair's ID and its
  rev) to the document's own `pending_events`, in the same write (the T13 outbox). The relay moves it.
- T21 P3: a block that applies also appends one revocation entry (`trust.revocations`) in the same write.
- After the write, both profiles' `policy_epoch` is bumped (profile's own write), so cached cards are never reused.
- Blocking never deletes the other person's data, and unblock restores normal policy.
"""
from __future__ import annotations

import hashlib
import os
from datetime import datetime, timedelta, timezone

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import DuplicateKeyError

from modules.platform_events.producer import with_event
from modules.trust import revocations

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
    """A compare-and-set on `rev` (an upsert for a pair's first block). False: another write won; re-read.
    T21 P3 (REQ-196): when the pair goes from not blocked to blocked, its one revocation entry (both directions) and
    `trust.revoked` ride in this same write. A second member's block on a blocked pair revokes nothing new."""
    applies = bool(by) and not (doc or {}).get("by")
    also = [revocations.pending(revocations.new_id(), revocations.entry("block", pair, "mutual"))] if applies else []
    pipeline = await with_event(d, {"$set": {"by": by, "pair": pair, "updated_at": _now()}, "$inc": {"rev": 1}},
                                EVENT, pid, "rev", also=also)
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


# ---------------------------------------------------------------------------------- T18 P2 (CS-023): mutes
MUTES = "relationships_mutes"
DURATIONS = {"8h": timedelta(hours=8), "7d": timedelta(days=7), "30d": timedelta(days=30), "until_removed": None}
SCOPES = ("person", "topic")  # topic is representable; this phase refuses it (REQ-107)


def clock() -> datetime:
    """The mute clock. Tests inject one (Q-4 clock jumps); expiry is always evaluated against it at read time."""
    return datetime.now(timezone.utc)


def _aware(dt):
    return dt if dt is None or dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def mute_id(viewer: str, target: str, scope: str = "person") -> str:
    """One document per (viewer, target, scope); an opaque `mut_` ID that says nothing about either account."""
    n = int.from_bytes(hashlib.sha256(f"{viewer}|{target}|{scope}".encode()).digest()[:17], "big")
    return "mut_" + "".join(_B32[(n >> (5 * i)) & 31] for i in range(25, -1, -1))


def active(doc: dict | None, now: datetime) -> bool:
    """REQ-108: a mute holds while `until` is null (until removed) or still ahead. Nothing re-applies it."""
    return doc is not None and (doc.get("until") is None or _aware(doc["until"]) > now)


async def mute(d, viewer: str, target: str, duration: str, scope: str = "person") -> datetime | None:
    """Mute, or re-mute (it replaces the old mute: a compare-and-set on `rev`). Returns the new `until`."""
    mid = mute_id(viewer, target, scope)
    for _ in range(5):
        doc = await d[MUTES].find_one({"_id": mid})
        now = clock()
        until = None if DURATIONS[duration] is None else now + DURATIONS[duration]
        upd = {"$set": {"viewer": viewer, "target": target, "scope": scope, "until": until, "at": now},
               "$inc": {"rev": 1}}
        try:
            r = await d[MUTES].update_one({"_id": mid, "rev": doc["rev"]} if doc else {"_id": mid}, upd,
                                          upsert=doc is None)
        except DuplicateKeyError:
            continue
        if r.matched_count == 1 or r.upserted_id is not None:
            return until
    raise RuntimeError("mute: too much contention")


async def muted(d, viewer: str | None, target: str, scope: str = "person") -> dict | None:
    """The viewer's active mute of the target now, or None."""
    if not viewer or viewer == target:
        return None
    doc = await d[MUTES].find_one({"_id": mute_id(viewer, target, scope)}, {"until": 1, "rev": 1})
    return doc if active(doc, clock()) else None


async def unmute(d, viewer: str, target: str, scope: str = "person") -> bool:
    """False when there is no active mute (the caller answers 404). Removes only the mute it read (rev)."""
    for _ in range(5):
        doc = await d[MUTES].find_one({"_id": mute_id(viewer, target, scope)}, {"rev": 1, "until": 1})
        if not active(doc, clock()):
            return False
        if (await d[MUTES].delete_one({"_id": doc["_id"], "rev": doc["rev"]})).deleted_count:
            return True
    raise RuntimeError("unmute: too much contention")


async def my_mutes(d, viewer: str, after: str | None, limit: int) -> list[dict]:
    now = clock()
    flt: dict = {"viewer": viewer, "scope": "person", "$or": [{"until": None}, {"until": {"$gt": now}}]}
    if after:
        flt["_id"] = {"$gt": after}
    return [doc async for doc in d[MUTES].find(flt, {"target": 1, "until": 1}).sort("_id", 1).limit(limit)]


async def sweep_one(d, doc: dict, now: datetime) -> bool:
    """Remove one expired mute only if it is still the one that was read (same rev, still expired): a newer
    re-mute (rev moved on) is never touched. Idempotent: a second run finds nothing."""
    r = await d[MUTES].delete_one({"_id": doc["_id"], "rev": doc["rev"], "until": {"$ne": None, "$lte": now}})
    return r.deleted_count == 1


async def sweep_expired(d, limit: int = 500) -> int:
    """Housekeeping only: expired mutes already have no effect (read-time expiry). Not scheduled in this phase."""
    now, n = clock(), 0
    async for doc in d[MUTES].find({"until": {"$ne": None, "$lte": now}}, {"rev": 1}).limit(limit):
        n += await sweep_one(d, doc, now)
    return n


async def hidden(d, viewer: str, authors: frozenset[str]) -> frozenset[str]:
    """For `policy.filter_candidates`: the authors blocked either way with the viewer, or muted by the viewer now."""
    if not viewer or not authors:
        return frozenset()
    by_pair = {pair_id(viewer, a): a for a in authors}
    by_mute = {mute_id(viewer, a): a for a in authors}
    out = {by_pair[doc["_id"]] async for doc in d[BLOCKS].find(
        {"_id": {"$in": list(by_pair)}, "by.0": {"$exists": True}}, {"_id": 1})}
    now = clock()
    out |= {by_mute[doc["_id"]] async for doc in d[MUTES].find({"_id": {"$in": list(by_mute)}}, {"until": 1})
            if active(doc, now)}
    return frozenset(out)


async def erase(d, account: str) -> dict:
    """T18 P3b-2 (CS-024), the erase runner's stage 6. The account's own blocks are removed through `_write` (the
    compare-and-set; a lost race re-reads). Blocks OF the account stay, as IDs-only rows, so the other member stays
    protected. Every mute by or of the account is deleted. A resume finds nothing left to remove."""
    removed = 0
    async for ref in d[BLOCKS].find({"by.account": account}, {"_id": 1}):
        for _ in range(5):
            doc = await d[BLOCKS].find_one({"_id": ref["_id"]}, {"pending_events": 0})
            by = list(doc.get("by") or [])
            if not any(x["account"] == account for x in by):
                break
            if await _write(d, doc["_id"], doc, [x for x in by if x["account"] != account], doc["pair"]):
                removed += 1
                break
    kept = await d[BLOCKS].count_documents({"pair": account, "by.0": {"$exists": True}})
    mutes = (await d[MUTES].delete_many({"$or": [{"viewer": account}, {"target": account}]})).deleted_count
    return {"purged": {"blocks_by_removed": removed, "mutes_deleted": mutes},
            "retained_restricted": {"relationships_blocks": kept}}
