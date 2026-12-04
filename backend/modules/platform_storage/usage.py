"""Storage cost attribution, caps and the anomaly pause (Tribe 16 P4, CS-178; REQ-76, REQ-77; JRN-60).

- **Counters:** `storage_usage` holds one document per purpose and UTC day (`<purpose>:<YYYY-MM-DD>`):
  `bytes_put`, `objects_put`, `bytes_pinned` (ciphertext pinned that day: the live stored bytes), `residue_bytes`,
  `bytes_served`, `reads`, `put_attempts`, `failures`. It has no user id. Served bytes also go into
  `storage_usage_hourly` (`<purpose>:<YYYY-MM-DDTHH>`) for the anomaly baseline. Each operation is one upserted `$inc`
  per document.
- **Per user:** `storage_usage_users` (`<account_id>:<purpose>:<day>`) holds served bytes and reads, only for the
  per-user cap. It is keyed by the opaque account id, deleted by a TTL index 2 days after its day, and never logged.
- **Caps (purposes.Purpose):** per user per day: uploads (`daily_quota`) and bytes served (`user_served_per_day`).
  Per purpose per day, global: bytes put and bytes served. Over a per-user cap: `429 storage_quota`. Over a global
  cap: `503 storage_paused`. Both carry `Retry-After` = the seconds until the next UTC day.
- **Anomaly:** served bytes in the last hour > `ANOMALY_FACTOR` (3) x the hourly 7-day baseline, with the baseline
  never below the purpose's `anomaly_floor_per_hour`, pauses reads for that purpose (`storage_controls`). This writes
  one audit record and one scrubbed warning (purpose and byte counts only) and shows in `ops status` with an alarm.
  While paused, grants and reads for the purpose get `503 storage_paused`, so a surge cannot escalate. An operator
  resumes with `ops resume --purpose P --operator --reason`.
"""
from __future__ import annotations

import logging
import time
from datetime import datetime, timedelta, timezone

from .purposes import PURPOSES

USAGE, HOURLY, USERS, CONTROLS = "storage_usage", "storage_usage_hourly", "storage_usage_users", "storage_controls"
ANOMALY_FACTOR, BASELINE_HOURS, CHECK_EVERY_S = 3.0, 7 * 24, 10.0
log = logging.getLogger(__name__)
_last_check: dict[str, float] = {}


class Capped(Exception):
    def __init__(self, status: int, code: str, retry_after: int):
        super().__init__(code)
        self.status, self.code, self.retry_after = status, code, retry_after


def _now() -> datetime:
    return datetime.now(timezone.utc)


def day(t: datetime) -> str:
    return t.strftime("%Y-%m-%d")


def hour(t: datetime) -> str:
    return t.strftime("%Y-%m-%dT%H")


def to_midnight(t: datetime) -> int:
    nxt = (t + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return max(1, int((nxt - t).total_seconds()))


async def count(d, purpose: str, now: datetime | None = None, **inc: int) -> None:
    now = now or _now()
    await d[USAGE].update_one({"_id": f"{purpose}:{day(now)}"}, {"$inc": inc, "$setOnInsert": {"purpose": purpose,
                                                                                               "day": day(now)}},
                              upsert=True)


async def served(d, purpose: str, actor: str, n: int, now: datetime | None = None) -> None:
    now = now or _now()
    await count(d, purpose, now, bytes_served=n, reads=1)
    await d[HOURLY].update_one({"_id": f"{purpose}:{hour(now)}"}, {"$inc": {"bytes_served": n},
                                                                    "$setOnInsert": {"purpose": purpose, "hour": hour(now)}},
                               upsert=True)
    await d[USERS].update_one({"_id": f"{actor}:{purpose}:{day(now)}"}, {
        "$inc": {"bytes_served": n, "reads": 1},
        "$setOnInsert": {"expires_at": now.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=2)}},
        upsert=True)


async def _today(d, purpose: str, now: datetime) -> dict:
    return await d[USAGE].find_one({"_id": f"{purpose}:{day(now)}"}) or {}


async def paused(d, purpose: str) -> dict | None:
    return await d[CONTROLS].find_one({"_id": purpose, "reads_paused": True})


async def check_put(d, purpose: str, size: int, now: datetime | None = None) -> None:
    now = now or _now()
    if (await _today(d, purpose, now)).get("bytes_put", 0) + size > PURPOSES[purpose].global_put_per_day:
        raise Capped(503, "storage_paused", to_midnight(now))


async def check_read(d, purpose: str, actor: str, size: int, now: datetime | None = None) -> None:
    """Before bytes are fetched: an anomaly pause, then the global cap, then the user's own cap."""
    now = now or _now()
    p = PURPOSES[purpose]
    if await paused(d, purpose):
        raise Capped(503, "storage_paused", 60)
    if (await _today(d, purpose, now)).get("bytes_served", 0) + size > p.global_served_per_day:
        raise Capped(503, "storage_paused", to_midnight(now))
    mine = await d[USERS].find_one({"_id": f"{actor}:{purpose}:{day(now)}"}) or {}
    if mine.get("bytes_served", 0) + size > p.user_served_per_day:
        raise Capped(429, "storage_quota", to_midnight(now))


async def window(d, purpose: str, now: datetime) -> tuple[float, float]:
    """(served in the last 60 minutes, the hourly 7-day baseline before that)."""
    cur, prev = hour(now), hour(now - timedelta(hours=1))
    hours = [hour(now - timedelta(hours=h)) for h in range(2, BASELINE_HOURS + 2)]
    docs = {x["_id"].split(":", 1)[1]: x.get("bytes_served", 0) async for x in
            d[HOURLY].find({"_id": {"$in": [f"{purpose}:{h}" for h in (cur, prev, *hours)]}})}
    frac = 1 - now.minute / 60
    last = docs.get(cur, 0) + docs.get(prev, 0) * frac
    return last, sum(docs.get(h, 0) for h in hours) / BASELINE_HOURS


async def watch(d, purpose: str, now: datetime | None = None, force: bool = False) -> bool:
    """After a read: at most every CHECK_EVERY_S per purpose and process; True when this call paused reads."""
    if not force and time.monotonic() - _last_check.get(purpose, -1e9) < CHECK_EVERY_S:
        return False
    _last_check[purpose] = time.monotonic()
    now = now or _now()
    ctl = await d[CONTROLS].find_one({"_id": purpose}) or {}
    if ctl.get("resumed_at") and now - ctl["resumed_at"].replace(tzinfo=timezone.utc) < timedelta(hours=1):
        return False  # an operator resumed this hour: the same surge does not pause it again
    last, base = await window(d, purpose, now)
    limit = ANOMALY_FACTOR * max(base, PURPOSES[purpose].anomaly_floor_per_hour)
    if last <= limit:
        return False
    r = await d[CONTROLS].update_one({"_id": purpose, "reads_paused": {"$ne": True}}, {"$set": {
        "reads_paused": True, "paused_at": now, "by": "anomaly", "served_last_hour": int(last),
        "baseline_per_hour": int(base), "limit": int(limit)}}, upsert=True)
    if not (r.modified_count or r.upserted_id):
        return False  # already paused: one record, one warning per episode
    await d["storage_audit"].insert_one({"at": now, "kind": "reads_paused", "purpose": purpose, "by": "anomaly",
                                         "served_last_hour": int(last), "baseline_per_hour": int(base)})
    log.warning("storage reads paused for purpose=%s: served_last_hour=%d > limit=%d (baseline_per_hour=%d)",
                purpose, int(last), int(limit), int(base))
    return True


async def resume(d, purpose: str, operator: str, reason: str) -> bool:
    r = await d[CONTROLS].update_one({"_id": purpose, "reads_paused": True}, {"$set": {
        "reads_paused": False, "resumed_at": _now(), "resumed_by": operator}})
    await d["storage_audit"].insert_one({"at": _now(), "kind": "reads_resumed", "purpose": purpose,
                                         "operator": operator, "reason": reason, "changed": bool(r.modified_count)})
    return bool(r.modified_count)


STAGES = {"put": "bytes_put", "store": "bytes_pinned", "serve": "bytes_served", "residue": "residue_bytes"}


async def cost(d, days: int = 7, now: datetime | None = None) -> dict:
    """By purpose and stage: this period vs the one before (bytes; no user data), and the biggest change."""
    now = now or _now()
    cur = {day(now - timedelta(days=i)) for i in range(days)}
    prev = {day(now - timedelta(days=i)) for i in range(days, 2 * days)}
    out = {}
    for purpose in PURPOSES:
        rows = [x async for x in d[USAGE].find({"purpose": purpose, "day": {"$in": sorted(cur | prev)}})]
        stored_total = sum([x.get("bytes_pinned", 0) + x.get("residue_bytes", 0)
                            async for x in d[USAGE].find({"purpose": purpose})])
        stages = {}
        for stage, field in STAGES.items():
            a = sum(x.get(field, 0) for x in rows if x["day"] in cur)
            b = sum(x.get(field, 0) for x in rows if x["day"] in prev)
            stages[stage] = {"this_period": a, "previous_period": b, "change": a - b}
        top = max(stages, key=lambda s: abs(stages[s]["change"]))
        t = sum(x.get(f, 0) for x in rows if x["day"] in cur for f in ("put_attempts",))
        f = sum(x.get("failures", 0) for x in rows if x["day"] in cur)
        out[purpose] = {"days": days, "stages": stages, "stored_at_provider_bytes": stored_total,
                        "put_attempts": t, "put_failures": f,
                        "explained_by": top if stages[top]["change"] else None}
    return out
