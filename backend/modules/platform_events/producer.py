"""The producer side of the outbox (Tribe 13 P1, CS-163; REQ-1, REQ-2, REQ-5; D-44).

An owning module keeps its own field update and passes it through `with_event`. The result is one update pipeline
for the same `update_one` / `find_one_and_update`, so the state and its event commit together in one document,
with no transaction (D-01: preview is a standalone server):

1. the owner's `$set` / `$inc` / `$unset`, unchanged in effect;
2. `relay_fence` raised to at least the current relay fence (the Tribe 3 fence floor, so a stale relay that read
   this entity before a newer grant is refused at claim and at clear);
3. one immutable event appended to `pending_events`: `{event_id, type, entity_id, rev, at}`. `rev` is the owner's
   version field *after* step 1, read inside the same update. IDs, types and revs only, never a body (Q-6).

The caller answers from the committed document as before. Delivery happens later, in the relay (REQ-2).
"""
from __future__ import annotations

import os
import re
from datetime import datetime, timezone

from .relay import current_fence

TYPES = ("identity.method_added", "identity.method_removed", "identity.account_locked", "identity.account_unlocked",
         "storage.asset_ready",  # T16 P1 (REQ-69): produced by platform_storage on its own storage_assets document
         "profile.changed",  # T17 P1 (REQ-87): produced by profile on its own profiles document
         "policy.relationship_changed",  # T18 P1
         "identity.deletion_requested", "identity.deletion_cancelled",
         "moderation.report_received", "moderation.action_applied",
         "trust.revoked")  # T18 P3a: produced by identity on identity_deletions; T19 P1: by safety on its own report
EVENT_KEYS = ("event_id", "type", "entity_id", "rev", "at")
ID = re.compile(r"^[a-z]{2,5}_[0-9A-HJKMNP-TV-Z]{26}$")  # what an owner ID looks like (the Q-6 schema test)
_B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


def event_id(now_ms: int | None = None) -> str:
    """evt_ + ULID: 48-bit milliseconds then 80 random bits, Crockford base32, so IDs sort by time."""
    n = ((now_ms if now_ms is not None else int(datetime.now(timezone.utc).timestamp() * 1000)) << 80) | \
        int.from_bytes(os.urandom(10), "big")
    return "evt_" + "".join(_B32[(n >> (5 * i)) & 31] for i in reversed(range(26)))


def _owner_stages(update: dict) -> list[dict]:
    unknown = set(update) - {"$set", "$inc", "$unset"}
    if unknown:
        raise ValueError(f"with_event takes $set, $inc and $unset only, not {sorted(unknown)}")
    sets = {k: {"$literal": v} for k, v in update.get("$set", {}).items()}
    sets.update({k: {"$add": [{"$ifNull": [f"${k}", 0]}, n]} for k, n in update.get("$inc", {}).items()})
    out = [{"$set": sets}] if sets else []
    if update.get("$unset"):
        out.append({"$unset": sorted(update["$unset"])})
    return out


async def with_event(d, update: dict, type_: str, entity_id: str, rev_field: str, also: list[dict] = ()) -> list[dict]:
    """The owner's update plus its event, as one update pipeline (see the module docstring). `also` (T21 P3): more
    events for the same write, already literal (`trust.revocations.pending`), appended after it in order."""
    # a programming error, caught by the tests; the entity ID is the owner's opaque _id
    if type_ not in TYPES or any(e["type"]["$literal"] not in TYPES for e in also):
        raise ValueError(f"unknown event type {type_!r}")
    try:  # the fence only narrows a stale relay's window; exactly-once never depends on it, so it never fails a write
        fence = await current_fence(d)
    except Exception:  # noqa: BLE001
        fence = 0
    event = {"event_id": {"$literal": event_id()}, "type": {"$literal": type_},
             "entity_id": {"$literal": entity_id}, "rev": f"${rev_field}",
             "at": {"$literal": datetime.now(timezone.utc)}}
    return [*_owner_stages(update),
            {"$set": {"relay_fence": {"$max": [{"$ifNull": ["$relay_fence", 0]}, fence]},
                      "pending_events": {"$concatArrays": [{"$ifNull": ["$pending_events", []]}, [event, *also]]}}}]

