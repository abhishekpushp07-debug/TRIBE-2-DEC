"""Per-entity event restriction watermark (Tribe 14 P1, CS-166; REQ-17; D-48).

`events_restrictions` holds `{_id: entity_id, watermark, by, reason, set_at, audit[-20:]}`.
- An event is **covered** when `event.at <= watermark`. A covered event's effect is never reissued: not by a
  dry run (listed as `restricted`), not by an apply, and not by a normal consume (`skipped` / `restricted`).
- Operators set it today. Later erasure features will write the same document (D-48).
- The reason is a code, not free text, and the operator name may not contain `@`, so the record holds IDs and codes
  only (Q-7).
- A watermark only moves forward (`$max`), so a later, earlier-dated restriction can never uncover events.
"""
from __future__ import annotations

from datetime import datetime, timezone

RESTRICTIONS = "events_restrictions"
REASONS = ("privacy_request", "erasure", "legal_hold", "operator_test")


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def check_operator(operator: str, reason: str) -> None:
    if not operator.strip() or not reason.strip():
        raise SystemExit("refused: --operator and --reason are required")
    if "@" in operator or "@" in reason:
        raise SystemExit("refused: operator and reason must not hold an address")


def restrict(db, entity_id: str, reason: str, operator: str, at: datetime | None = None) -> dict:
    """Set (or raise) the watermark; a sync pymongo `db`, as the operator command line uses."""
    if reason not in REASONS:
        raise SystemExit(f"refused: --reason must be one of {', '.join(REASONS)}")
    check_operator(operator, reason)
    if "@" in entity_id:
        raise SystemExit("refused: --entity must be an opaque entity ID")
    now = datetime.now(timezone.utc)
    mark = at or now
    if (mark - now).total_seconds() > 60:
        raise SystemExit("refused: --at may not be in the future (a watermark never moves back)")
    entry = {"watermark": mark, "by": operator, "reason": reason, "at": now}
    db[RESTRICTIONS].update_one({"_id": entity_id}, {"$max": {"watermark": mark},
                                                     "$set": {"by": operator, "reason": reason, "set_at": now},
                                                     "$push": {"audit": {"$each": [entry], "$slice": -20}}},
                                upsert=True)
    wm = db[RESTRICTIONS].find_one({"_id": entity_id})["watermark"]
    settle(db, entity_id, wm)
    from modules.platform_contracts.projection import on_restricted  # noqa: PLC0415 - T15 P5: newest privacy wins
    on_restricted(db, entity_id)
    return {"entity_id": entity_id, "watermark": wm}


def settle(db, entity_id: str, watermark: datetime) -> dict:
    """T14 P3 (REQ-31): write the restriction into the receipts at once, not only into the watermark, so that no
    build reissues it, including an older build after a release rollback that knows nothing of `events_restrictions`.
    Every covered event of the entity, open in the outbox or still pending on its owner (not yet relayed), gets a
    final `skipped restricted` receipt (a waiting or dead-lettered one is closed the same way), and its row leaves
    the consumer's todo. Every build treats a final receipt as done (REQ-20). An attempt in flight is left to its own
    restriction check, which runs again after its commitment and before any call."""
    from .consumer import CONSUMER, DLQ, RECEIPTS  # noqa: PLC0415
    from .relay import OUTBOX, SOURCES  # noqa: PLC0415
    now, wm = datetime.now(timezone.utc), _utc(watermark)
    events = [r for r in db[OUTBOX].find({"entity_id": entity_id, "todo": CONSUMER},
                                         {"type": 1, "rev": 1, "seq": 1, "at": 1}) if _utc(r["at"]) <= wm]
    for src in SOURCES:
        owner = db[src].find_one({"_id": entity_id}, {"pending_events": 1}) or {}
        events += [{"_id": e["event_id"], "type": e["type"], "rev": e.get("rev", e.get("seq")), "at": e["at"]}
                   for e in owner.get("pending_events", []) if _utc(e["at"]) <= wm]
    closed = {"status": "skipped", "reason": "restricted", "updated_at": now}
    out = {"settled": 0}
    for e in events:
        rid = f"{CONSUMER}:{e['_id']}"
        db[RECEIPTS].update_one({"_id": rid}, {"$setOnInsert": {
            "consumer": CONSUMER, "event_id": e["_id"], "entity_id": entity_id, "type": e["type"], "rev": e.get("rev", e.get("seq")),
            "attempt": 0, "created_at": now, **closed}}, upsert=True)
        db[RECEIPTS].update_one({"_id": rid, "status": {"$in": ["retry", "dead"]}}, {"$set": closed})
        if db[RECEIPTS].find_one({"_id": rid, "status": "skipped", "reason": "restricted"}, {"_id": 1}):
            out["settled"] += 1
            db[OUTBOX].update_one({"_id": e["_id"], "todo": CONSUMER}, [  # as consumer._done (T17-R3: the same filter,
                # so a row the live consumer finished meanwhile, its todo already dropped, is left alone)
                {"$set": {"todo": {"$filter": {"input": "$todo", "cond": {"$ne": ["$$this", CONSUMER]}}}}},
                {"$set": {"todo": {"$cond": [{"$eq": [{"$size": "$todo"}, 0]}, "$$REMOVE", "$todo"]},
                          "due_at": "$$REMOVE"}}])
            db[DLQ].update_one({"_id": rid, "state": "open"}, {"$set": {"state": "restricted", "updated_at": now},
                                                               "$push": {"audit": {"$each": [{
                                                                   "action": "restricted", "by": "restriction",
                                                                   "at": now}], "$slice": -20}}})
    return out


async def covers(d, entity_id: str, at: datetime) -> bool:
    doc = await d[RESTRICTIONS].find_one({"_id": entity_id}, {"watermark": 1})
    return bool(doc) and _utc(at) <= _utc(doc["watermark"])


async def watermarks(d, entity_ids: list[str]) -> dict[str, datetime]:
    return {r["_id"]: _utc(r["watermark"]) async for r in d[RESTRICTIONS].find({"_id": {"$in": entity_ids}},
                                                                                {"watermark": 1})}
