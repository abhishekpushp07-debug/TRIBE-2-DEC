"""Dead letters and alarms (Tribe 14 P2, CS-167; REQ-21..REQ-26).

**`events_dlq`** has one entry per `(consumer, event_id)`: `{_id, consumer, event_id, entity_id, type, reason,
attempts, state: open|requeued|discarded, at, updated_at, audit[-20:]}`. It holds IDs, the type, a reason code and
attempts only. The consumer writes it (`consumer._dead`); operators act on it here (`ops dlq ...`):

- **`requeue`** puts the receipt back to `retry` (due now, with a fresh 5-call budget) and the row back in the
  consumer's `todo`. It is refused with:
  - `restricted`, when the entity's watermark covers the event (REQ-17);
  - `final_receipt`, when the receipt is final (REQ-20: never a second notice);
  - `discarded`, when the entry was discarded;
  - `not_open`, for any other entry that is not open.
- **`discard`** closes the entry for good. The receipt becomes final (`skipped` / `discarded`), so neither a requeue
  nor a replay can run it again.

**Alarms (REQ-24; the D-45 production gate):**
- `dlq_age`: the oldest open dead letter is older than 1 hour.
- `pending_age`: the oldest pending event, either on an entity (not yet relayed) or in the outbox (not yet consumed
  and due), is older than 15 minutes.

`check` only reads. The worker logs one scrubbed warning when an alarm episode starts, and one info line when it
ends, never once per loop.
"""
from __future__ import annotations

import inspect
from datetime import datetime, timezone

from .restrictions import RESTRICTIONS, _utc, check_operator

DLQ, RECEIPTS, OUTBOX = "events_dlq", "events_receipts", "events_outbox"
DLQ_AGE_S, PENDING_AGE_S = 3600, 900
FINAL = ("applied", "skipped", "failed")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _audit(db, entry_id: str, action: str, operator: str, reason: str, **fields) -> None:
    e = {"action": action, "by": operator, "reason": reason, "at": _now()}
    db[DLQ].update_one({"_id": entry_id}, {"$set": {**fields, "updated_at": e["at"]},
                                           "$push": {"audit": {"$each": [e], "$slice": -20}}})


def list_open(db, limit: int = 50) -> list[dict]:
    return list(db[DLQ].find({"state": "open"}, {"audit": 0}).sort("at", 1).limit(limit))


def show(db, entry_id: str) -> dict | None:
    return db[DLQ].find_one({"_id": entry_id})


def requeue(db, entry_id: str, operator: str, reason: str) -> dict:
    check_operator(operator, reason)
    e = db[DLQ].find_one({"_id": entry_id})
    if e is None:
        return {"refused": "not_found"}
    if e["state"] != "open":
        return {"refused": "discarded" if e["state"] == "discarded" else "not_open"}
    if e.get("reason") == "contract_violation":  # T15 REQ-37: never delivered as it is; fix the producer, discard
        return {"refused": "contract_violation"}
    rec = db[RECEIPTS].find_one({"_id": entry_id}) or {}
    held = e.get("reason") == "schema_refused" and rec.get("reason") == "schema_refused"  # T15 REQ-45: no effect ran
    if rec.get("status") in FINAL and not held:
        return {"refused": "final_receipt"}
    if held:  # an adapter may exist now: due again; the consumer adapts it or holds it again
        from modules.platform_contracts.adapters import as_current  # noqa: PLC0415
        if as_current(db[OUTBOX].find_one({"_id": e["event_id"]}) or {})[2]:
            return {"refused": "no_adapter"}
    row = db[OUTBOX].find_one({"_id": e["event_id"]}, {"at": 1, "entity_id": 1}) or {}
    mark = db[RESTRICTIONS].find_one({"_id": row.get("entity_id")}, {"watermark": 1})
    if mark and row.get("at") and _utc(row["at"]) <= _utc(mark["watermark"]):
        return {"refused": "restricted"}
    now = _now()
    db[RECEIPTS].update_one({"_id": entry_id, "status": "skipped" if held else "dead"},
                            {"$set": {"status": "retry", "reason": "requeued", "next_at": now, "updated_at": now,
                                      "budget_base": rec.get("attempt", 0)}})
    db[OUTBOX].update_one({"_id": e["event_id"]}, {"$addToSet": {"todo": e["consumer"]}, "$unset": {"due_at": ""}})
    _audit(db, entry_id, "requeue", operator, reason, state="requeued")
    return {"requeued": entry_id}


def discard(db, entry_id: str, operator: str, reason: str) -> dict:
    check_operator(operator, reason)
    e = db[DLQ].find_one({"_id": entry_id})
    if e is None:
        return {"refused": "not_found"}
    if e["state"] == "discarded":
        return {"refused": "discarded"}
    db[RECEIPTS].update_one({"_id": entry_id, "status": {"$nin": list(FINAL)}},
                            {"$set": {"status": "skipped", "reason": "discarded", "updated_at": _now()}})
    db[OUTBOX].update_one({"_id": e["event_id"]}, {"$pull": {"todo": e["consumer"]}})
    _audit(db, entry_id, "discard", operator, reason, state="discarded")
    return {"discarded": entry_id}


async def check(d) -> dict:
    """The two alarms, from reads only."""
    now = _now()
    oldest_dlq = await d[DLQ].find_one({"state": "open"}, {"at": 1}, sort=[("at", 1)])
    oldest_row = await d[OUTBOX].find_one({"todo": {"$exists": True},
                                           "$or": [{"due_at": {"$exists": False}}, {"due_at": {"$lte": now}}]},
                                          {"at": 1}, sort=[("at", 1)])
    oldest_entity = None
    agg = d.identity_accounts.aggregate([{"$match": {"pending_events.event_id": {"$exists": True}}},
                                         {"$project": {"first": {"$min": "$pending_events.at"}}},
                                         {"$sort": {"first": 1}}, {"$limit": 1}])
    if inspect.isawaitable(agg):  # T19 PERF-1: PyMongo's async client (the worker) returns the cursor from a coroutine
        agg = await agg
    async for x in agg:
        oldest_entity = x["first"]
    pend = [t for t in (oldest_row and oldest_row["at"], oldest_entity) if t]
    dlq_s = (now - _utc(oldest_dlq["at"])).total_seconds() if oldest_dlq else None
    pend_s = (now - _utc(min(pend, key=_utc))).total_seconds() if pend else None
    return {"dlq_oldest_s": round(dlq_s, 1) if dlq_s is not None else None,
            "pending_oldest_s": round(pend_s, 1) if pend_s is not None else None,
            "dlq_age": dlq_s is not None and dlq_s > DLQ_AGE_S,
            "pending_age": pend_s is not None and pend_s > PENDING_AGE_S}


class Episodes:
    """One warning per alarm episode, per process: on the off->on edge only (and one info line when it clears)."""
    def __init__(self, log):
        self.log, self.active = log, set()

    def observe(self, state: dict) -> None:
        for name, age in (("dlq_age", "dlq_oldest_s"), ("pending_age", "pending_oldest_s")):
            if state[name] and name not in self.active:
                self.active.add(name)
                self.log.warning("events alarm %s: oldest_s=%s", name, state[age])
            elif not state[name] and name in self.active:
                self.active.discard(name)
                self.log.info("events alarm %s cleared", name)
