"""The revocation ledger (Tribe 21 P3, CS-141; REQ-196, REQ-197; D-98).

- **When:** a profile field's audience narrows (`policy.narrowed`), a block applies (a pair goes from not blocked to
  blocked), `moderation_hidden` is set, or an erasure reaches the profile stage. Each appends exactly one ledger
  entry and one IDs-only `trust.revoked` v1 event (entity = the entry's `rvk_` ID, rev 1).
- **Atomic with the change (the T13 way):** for an audience narrowing and a block the entry rides inside the owner's
  own update pipeline, as the event's `ledger` part (`producer.with_event(..., also=[...])`); the relay writes the
  `trust_revocations` row (an upsert by the entry ID, so a re-relay adds nothing) before it copies the event, and
  strips `ledger` from what it copies. A hide and an erasure are resumable steps (the moderation decision and the
  erase runner re-run them), so their entry is the ledger row itself, written once by a deterministic ID
  (`hidden:<decision>`, `erasure:<account>`) with the event in its own `pending_events` (`record`); the ledger is a
  relay source.
- **Row:** `cause`, `subjects` (account IDs), `scope` (`all`: every viewer but the subject; `mutual`: the two
  subjects of a block, each against the other), `fields` (field names, audience only), `at` (the event's own time:
  the ledger time that lag is measured from), `event_id`, and per consumer `applied.<consumer>` and
  `lag_ms.<consumer>` (set once, by the consumer). IDs, enums, counts and times only; never a value or an email.
- Canonical reads never wait for any of this: every read decides from the live documents (policy epoch, blocks,
  the hidden row, the erasure watermark). The ledger only drives the clean-up of derived stores
  (`platform_events.revocation_fanout`).
"""
from __future__ import annotations

import hashlib
from datetime import UTC, datetime

from pymongo.errors import DuplicateKeyError

from modules.platform_events.producer import event_id

LEDGER = "trust_revocations"
TYPE = "trust.revoked"
CAUSES = ("audience_narrowed", "block", "hidden", "erasure")
SCOPES = ("all", "mutual")
_B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


def clock() -> datetime:
    return datetime.now(UTC)


def new_id(key: str | None = None) -> str:
    """`rvk_` + 26 Crockford base32 characters: from the key's sha256 (a resumable step), else a fresh ULID."""
    if key is None:
        return "rvk_" + event_id()[4:]
    n = int.from_bytes(hashlib.sha256(key.encode()).digest()[:17], "big")
    return "rvk_" + "".join(_B32[(n >> (5 * i)) & 31] for i in range(25, -1, -1))


def entry(cause: str, subjects: list[str], scope: str = "all", fields: list[str] | None = None) -> dict:
    if cause not in CAUSES or scope not in SCOPES or not subjects or not all(isinstance(s, str) for s in subjects):
        raise ValueError("a revocation entry takes a registered cause and scope and account IDs")
    return {"cause": cause, "subjects": sorted(subjects), "scope": scope, "fields": sorted(fields or [])}


def pending(rid: str, ledger: dict) -> dict:
    """The event for an owner's pipeline (`with_event(..., also=[...])`), with the entry as its `ledger` part."""
    return {"event_id": {"$literal": event_id()}, "type": {"$literal": TYPE}, "entity_id": {"$literal": rid},
            "rev": {"$literal": 1}, "at": {"$literal": clock()}, "ledger": {"$literal": ledger}}


async def record(d, key: str, ledger: dict) -> str:
    """A resumable step's entry: the ledger row itself, once per key, with its event in its own pending_events."""
    from modules.platform_events.relay import current_fence  # noqa: PLC0415 - the relay imports this module
    rid, now = new_id(key), clock()
    try:
        fence = await current_fence(d)
    except Exception:  # noqa: BLE001 - the fence never fails a write (producer.with_event)
        fence = 0
    ev = {"event_id": event_id(), "type": TYPE, "entity_id": rid, "rev": 1, "at": now}
    try:
        await d[LEDGER].update_one({"_id": rid}, {"$setOnInsert": {**ledger, "at": now, "event_id": ev["event_id"],
                                                                   "pending_events": [ev], "relay_fence": fence}},
                                   upsert=True)
    except DuplicateKeyError:
        pass  # a concurrent resume wrote it first
    return rid


async def get(d, rid: str) -> dict | None:
    return await d[LEDGER].find_one({"_id": rid}, {"pending_events": 0, "relay_fence": 0})


async def mark_applied(d, rid: str, consumer: str, at: datetime, lag_ms: int) -> bool:
    """A consumer's applied mark and lag, set once (a compare-and-set on the mark being unset)."""
    r = await d[LEDGER].update_one({"_id": rid, f"applied.{consumer}": {"$exists": False}},
                                   {"$set": {f"applied.{consumer}": at, f"lag_ms.{consumer}": lag_ms}})
    return r.modified_count == 1


async def materialize(d, ev: dict, ledger: dict | None) -> None:
    """The relay, before it copies a `trust.revoked` event: the ledger row of an entry that rode in an owner's
    pipeline (an upsert by the entry ID, so a relay retry adds nothing). A `record`ed entry is already its row."""
    if ledger is None:
        return
    try:
        await d[LEDGER].update_one({"_id": ev["entity_id"]},
                                   {"$setOnInsert": {**ledger, "at": ev["at"], "event_id": ev["event_id"]}},
                                   upsert=True)
    except DuplicateKeyError:
        pass
