"""The migration ledger: the `schema_migrations` collection, one record per migration ID (Tribe 10 P1, REQ-1).

Each record holds the kind, owner and target collection, `schema_v` from and to, a state, a fenced `attempt`, a
checkpoint, the counts offered, accepted, completed and rejected, timings, notes and approvals. Every write is a
field-level update. A step is accepted only under the attempt that claimed the run, so a stale runner can never move
the checkpoint or the state (REQ-9).
"""
from __future__ import annotations

from datetime import datetime, timezone

from pymongo import ReturnDocument

from .spec import Migration

COLL = "schema_migrations"
CLAIMABLE = ("planned", "paused", "failed")
COUNTS = ("offered", "accepted", "completed", "rejected")


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def sync(d, migrations: tuple[Migration, ...]) -> None:
    """Add a `planned` record for each declared migration that has none. Existing records are never touched."""
    for m in migrations:
        await d[COLL].update_one({"_id": m.id}, {"$setOnInsert": {
            "kind": m.kind, "owner": m.owner, "collection": m.collection, "description": m.description,
            "schema_v": {"from": m.v_from, "to": m.v_to}, "state": "planned", "attempt": 0, "checkpoint": None,
            "counts": dict.fromkeys(COUNTS, 0), "timings": {"created_at": _now()}, "notes": {}, "approvals": []}},
            upsert=True)


async def claim(d, mid: str, states: tuple[str, ...] = CLAIMABLE) -> int | None:
    """Start a new attempt. Returns its number, or None when the migration isn't claimable."""
    r = await d[COLL].find_one_and_update(
        {"_id": mid, "state": {"$in": list(states)}},
        {"$set": {"state": "running", "timings.started_at": _now(), "pause_requested": False},
         "$inc": {"attempt": 1}}, return_document=ReturnDocument.AFTER)
    return r["attempt"] if r else None


async def advance(d, mid: str, attempt: int, checkpoint=None, counts: dict | None = None, **notes) -> bool:
    """Record a finished step under `attempt`. False when that attempt is stale."""
    upd: dict = {"$set": {"timings.updated_at": _now(), **{f"notes.{k}": v for k, v in notes.items()}}}
    if checkpoint is not None:
        upd["$set"]["checkpoint"] = checkpoint
    if counts:
        upd["$inc"] = {f"counts.{k}": v for k, v in counts.items()}
    r = await d[COLL].update_one({"_id": mid, "attempt": attempt, "state": "running"}, upd)
    return r.modified_count == 1


async def finish(d, mid: str, attempt: int, state: str, **notes) -> bool:
    r = await d[COLL].update_one({"_id": mid, "attempt": attempt, "state": "running"}, {"$set": {
        "state": state, f"timings.{state}_at": _now(), **{f"notes.{k}": v for k, v in notes.items()}}})
    return r.modified_count == 1


async def reopen(d, mid: str) -> int | None:
    """T10-R1: a new fenced attempt on a completed record. The finished attempt is pushed to `history` as it was,
    then the checkpoint and counts start again from empty. Returns the new attempt, or None if not completed."""
    r = await d[COLL].find_one_and_update({"_id": mid, "state": "completed"}, [{"$set": {
        "history": {"$concatArrays": [{"$ifNull": ["$history", []]}, [{
            "attempt": "$attempt", "state": "$state", "counts": "$counts", "checkpoint": "$checkpoint",
            "completed_at": "$timings.completed_at"}]]},
        "state": "running", "checkpoint": None, "counts": dict.fromkeys(COUNTS, 0), "pause_requested": False,
        "attempt": {"$add": ["$attempt", 1]}, "timings.started_at": _now()}}], return_document=ReturnDocument.AFTER)
    return r["attempt"] if r else None


async def request_pause(d, mid: str) -> bool:
    """REQ-10: the running backfill stops at its next window boundary and keeps its checkpoint."""
    r = await d[COLL].update_one({"_id": mid, "state": "running"}, {"$set": {"pause_requested": True}})
    return r.modified_count == 1


async def get(d, mid: str) -> dict | None:
    return await d[COLL].find_one({"_id": mid})


async def records(d) -> list[dict]:
    return [r async for r in d[COLL].find({}).sort("_id", 1)]
