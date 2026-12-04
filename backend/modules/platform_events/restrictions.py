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
    return {"entity_id": entity_id, "watermark": db[RESTRICTIONS].find_one({"_id": entity_id})["watermark"]}


async def covers(d, entity_id: str, at: datetime) -> bool:
    doc = await d[RESTRICTIONS].find_one({"_id": entity_id}, {"watermark": 1})
    return bool(doc) and _utc(at) <= _utc(doc["watermark"])


async def watermarks(d, entity_ids: list[str]) -> dict[str, datetime]:
    return {r["_id"]: _utc(r["watermark"]) async for r in d[RESTRICTIONS].find({"_id": {"$in": entity_ids}},
                                                                                {"watermark": 1})}
