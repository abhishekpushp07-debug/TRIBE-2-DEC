"""General task leases (Tribe 13 P3, CS-165; REQ-10, REQ-12; D-44).

- Each task kind has `KINDS[kind]` slots in `events_leases`, so at most N concurrent leases exist for the kind.
- A slot document is `{_id, kind, holder, fence, lease_until, heartbeat_at, granted_at}`.
- **Grant** takes a free slot (expired or never used), or renews the holder's own slot. It raises that slot's
  `fence` by one on every grant, so a later grant always outranks an earlier attempt.
- **Heartbeat** extends a live lease the holder still owns, and leaves the fence alone.
- **Expiry is bounded:** a TTL is at most `MAX_TTL_S`, and a lease that is not heartbeated simply runs out.
- **The relay has one slot**, the existing `relay` document. That gives exactly one active relay per environment,
  and its fence keeps rising from where P1 left it, so the producer's fence floor and every entity's
  `relay_fence` stay consistent.
- **The notice consumer has two slots,** `security_notice:0` and `security_notice:1`.

Work done under a lease names `(slot, fence)`. That pair is live only while the slot still holds that fence and
has not expired (`live`).
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

LEASES = "events_leases"
KINDS = {"relay": 1, "security_notice": 2, "replay": 1, "security_state": 1, "storage_sweeper": 1, "erasure": 1, "safety_triage": 1, "safety_actions": 1, "safety_deadlines": 1, "revocation_fanout": 1}  # T18 P3b-1: the erase runner  # T16 P3: the storage sweeper  # T15 P5: the projection  # at most N concurrent leases per kind (T14: one replay)
MAX_TTL_S = 60.0
MARGIN = timedelta(milliseconds=5)  # BSON datetimes are ms-precision; never act on the last instant


@dataclass(frozen=True)
class Lease:
    kind: str
    slot: str
    holder: str
    fence: int


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def slots(kind: str) -> list[str]:
    n = KINDS[kind]
    return [kind] if n == 1 else [f"{kind}:{i}" for i in range(n)]


async def grant(d, kind: str, holder: str, ttl: float) -> Lease | None:
    """A free slot (or the holder's own), with a fence one higher than that slot's last; None when all are live."""
    ttl, t = min(float(ttl), MAX_TTL_S), _now()
    until = t + timedelta(seconds=ttl)
    fields = {"kind": kind, "holder": holder, "lease_until": until, "heartbeat_at": t, "granted_at": t}
    own_first = sorted(slots(kind), key=lambda s: 0 if s == kind else 1)
    if KINDS[kind] > 1:  # a holder renews the slot it has before taking another
        mine = await d[LEASES].find_one({"_id": {"$in": own_first}, "holder": holder}, {"_id": 1})
        if mine:
            own_first.remove(mine["_id"])
            own_first.insert(0, mine["_id"])
    for slot in own_first:
        doc = await d[LEASES].find_one_and_update(
            {"_id": slot, "$or": [{"lease_until": {"$lt": t}}, {"holder": holder}]},
            {"$set": fields, "$inc": {"fence": 1}}, return_document=ReturnDocument.AFTER)
        if doc:
            return Lease(kind, slot, holder, doc["fence"])
        try:
            await d[LEASES].insert_one({"_id": slot, "fence": 1, **fields})
            return Lease(kind, slot, holder, 1)
        except DuplicateKeyError:
            continue  # live and someone else's
    return None


async def heartbeat(d, lease: Lease, ttl: float) -> bool:
    """Extend my live lease; False once it has run out or been granted to another attempt."""
    t = _now()
    r = await d[LEASES].update_one(
        {"_id": lease.slot, "fence": lease.fence, "holder": lease.holder, "lease_until": {"$gt": t + MARGIN}},
        {"$set": {"lease_until": t + timedelta(seconds=min(float(ttl), MAX_TTL_S)), "heartbeat_at": t}})
    return r.matched_count == 1


async def live(d, slot: str, fence: int) -> bool:
    doc = await d[LEASES].find_one({"_id": slot}, {"fence": 1, "lease_until": 1})
    return bool(doc) and doc["fence"] == fence and _utc(doc["lease_until"]) > _now() + MARGIN


async def release(d, lease: Lease) -> None:
    await d[LEASES].update_one({"_id": lease.slot, "fence": lease.fence, "holder": lease.holder},
                               {"$set": {"lease_until": _now() - timedelta(seconds=1)}})  # free now (ms-precise BSON)


async def table(d) -> list[dict]:
    """Every slot, for the operator status: holder, fence, seconds to expiry and since the last heartbeat."""
    t, out = _now(), []
    for kind in KINDS:
        for slot in slots(kind):
            doc = await d[LEASES].find_one({"_id": slot}) or {}
            until, beat = doc.get("lease_until"), doc.get("heartbeat_at")
            out.append({"kind": kind, "slot": slot, "holder": doc.get("holder"), "fence": doc.get("fence", 0),
                        "live": bool(until) and _utc(until) > t,
                        "expires_in_s": round((_utc(until) - t).total_seconds(), 1) if until else None,
                        "heartbeat_age_s": round((t - _utc(beat)).total_seconds(), 1) if beat else None})
    return out
