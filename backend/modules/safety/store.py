"""Safety reports (Tribe 19 P1, CS-133; REQ-119-REQ-127; D-63, D-72). The owner of `safety_reports`.

- **No existence oracle (REQ-120, Q-2):** every submission does the same lookups (handle, lifecycle, card,
  block) and the same writes, whatever the target. The receipt is identical in shape, status and headers for a
  real, unknown, erased, closing, hidden or blocked target.
  - **Unresolved:** an unknown, erased, closing or hidden target is stored `resolved: false`. Its subject is an
    opaque `h:` key derived from the handle, and it never opens a case.
  - **Blocked:** a target blocked in either direction is resolved. Reporting stays available whatever the block
    state is (REQ-121, D-63), which is why Blocked accounts has a Report entry.
- **Dedupe (REQ-122, Q-3):** one open report per reporter, subject and category. The partial unique index
  `open_dedupe` settles a race, and the loser gets the winner's receipt.
- **Limits (REQ-124):** at most 20 new reports per rolling hour and 60 per rolling day per reporter. A dedupe
  return is not a new report.
- **The note (REQ-123):** 0-500 characters after NFC, with control and hidden (format) characters refused. It is
  stored on the report only, and never goes into an event, a log line or a receipt.
- **Event (REQ-119):** one IDs-only `moderation.report_received` v1 per new report, through the T13 producer on
  the report's own write. It has no consumer until P2.
"""
from __future__ import annotations

import hashlib
import unicodedata
from datetime import datetime, timedelta, timezone

from pymongo.errors import DuplicateKeyError

from modules.identity.accounts import ulid
from modules.platform_events.producer import with_event

from . import policy

REPORTS = "safety_reports"
NOTE_MAX = 500
HOUR_LIMIT, DAY_LIMIT = 20, 60
ALLOWED_CONTROLS = {"\n"}


def clock() -> datetime:
    return datetime.now(timezone.utc)


class Refused(Exception):
    def __init__(self, status: int, code: str, retry_after: int | None = None):
        super().__init__(code)
        self.status, self.code, self.retry_after = status, code, retry_after


def clean_note(note: str | None) -> str:
    """NFC, trimmed, at most 500 characters; control (Cc) and hidden (Cf, Co, Cs, Cn) characters refused."""
    n = unicodedata.normalize("NFC", note or "").strip()
    if len(n) > NOTE_MAX:
        raise Refused(422, "report_note_too_long")
    if any(ch not in ALLOWED_CONTROLS and unicodedata.category(ch) in ("Cc", "Cf", "Co", "Cs", "Cn") for ch in n):
        raise Refused(422, "report_note_invalid")
    return n


def check(kind: str, category: str) -> None:
    if kind not in policy.BUILT_KINDS:
        raise Refused(422, "report_kind_unavailable")
    if category not in policy.SELECTABLE:
        raise Refused(422, "report_category_unknown")


def opaque(handle: str) -> str:
    return "h:" + hashlib.sha256(handle.strip().lower().encode()).hexdigest()[:32]


def can_report(viewer: str, subject: str) -> bool:
    """The safety check (REQ-121): any signed-in member may report anyone but themself, whatever the block or mute
    state is. It replaces `relationships.moderation.can_report`, which now delegates here."""
    return bool(viewer) and bool(subject) and viewer != subject


async def _limits(d, reporter: str, now: datetime) -> None:
    day = [r["received_at"] async for r in d[REPORTS].find(
        {"reporter": reporter, "received_at": {"$gt": now - timedelta(days=1)}}, {"received_at": 1})]
    hour = [t for t in day if _utc(t) > now - timedelta(hours=1)]
    for window, n, limit in ((timedelta(hours=1), len(hour), HOUR_LIMIT), (timedelta(days=1), len(day), DAY_LIMIT)):
        if n >= limit:
            oldest = min(_utc(t) for t in (hour if window == timedelta(hours=1) else day))
            raise Refused(429, "report_limit", max(1, int((oldest + window - now).total_seconds()) + 1))


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


async def submit(d, reporter: str, subject: str, resolved: bool, kind: str, category: str, note: str) -> dict:
    """Store a report, or return the open one for the same reporter, subject and category. The same work for a
    resolved and an unresolved subject."""
    now = clock()
    now = now.replace(microsecond=now.microsecond // 1000 * 1000)  # Mongo keeps milliseconds: one value everywhere
    existing = await d[REPORTS].find_one({"reporter": reporter, "subject": subject, "category": category, "open": True},
                                         {"received_at": 1, "state": 1})
    if existing:
        return {"receipt_id": existing["_id"], "status": existing["state"], "received_at": _utc(existing["received_at"])}
    await _limits(d, reporter, now)
    rid = "rpt_" + ulid(int(now.timestamp() * 1000))
    pipeline = await with_event(d, {"$set": {"reporter": reporter, "subject": subject, "kind": kind, "category": category,
                                             "note": note, "resolved": resolved, "open": True, "state": "received",
                                             "received_at": now, "policy": policy.VERSION},
                                    "$inc": {"rev": 1}}, "moderation.report_received", rid, "rev")
    try:
        await d[REPORTS].update_one({"_id": rid}, pipeline, upsert=True)
    except DuplicateKeyError:  # Q-3: a concurrent twin won the open slot; answer with its receipt
        won = await d[REPORTS].find_one({"reporter": reporter, "subject": subject, "category": category, "open": True},
                                        {"received_at": 1, "state": 1})
        return {"receipt_id": won["_id"], "status": won["state"], "received_at": _utc(won["received_at"])}
    return {"receipt_id": rid, "status": "received", "received_at": now}


async def mine(d, reporter: str, after: str | None, limit: int) -> list[dict]:
    flt: dict = {"reporter": reporter}
    if after:
        flt["_id"] = {"$lt": after}
    return [r async for r in d[REPORTS].find(flt, {"category": 1, "kind": 1, "state": 1, "received_at": 1,
                                                    "reviewed_at": 1}).sort("_id", -1).limit(limit)]
