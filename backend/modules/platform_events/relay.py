"""The fenced relay: `pending_events` -> `events_outbox` (Tribe 13 P1, CS-163; REQ-3, REQ-4; D-44).

The Tribe 3 design proof (`platform_probe/outbox.py`, unchanged) on the app's own collections, in motor:

- The lease is the general task lease (`leases.py`, P3), kind `relay` with one slot (the `relay` document), so
  exactly one relay runs per environment. The fence rises on every grant or renewal, and a grant raises
  `relay_fence` on every pending entity to the new fence (the fence floor).
- Each outbox row carries `todo`: the consumers subscribed to its type (P2).
- Move, per entity: check my lease -> **claim** (`relay_fence <= mine`, set to mine) -> **copy** every pending event
  into `events_outbox`, whose `_id` is the `event_id` (a duplicate key means already delivered) -> **clear** the
  copied events, only while `relay_fence == mine`.
- A stale relay stops at its lease check, and one paused past that check is refused by the entity fence at claim or
  at clear. A crash between copy and clear is healed by the next holder: its re-insert hits the unique key and it
  clears. So exactly-once in the outbox never depends on the fence, and nothing is lost (Q-1).

Only counts are logged, never an event (Q-6). The CLI runs one real relay process so a test can `kill -9` it at a
named point; crash points are refused outside test databases.

    python -m modules.platform_events.relay --db tribe_harness_w_main --holder H [--crash-at copied]
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import signal
import sys
from datetime import datetime, timezone

from pymongo.errors import DuplicateKeyError

from modules.platform_contracts import adapters, registry as contracts, versions

from . import leases

LEASES, OUTBOX = "events_leases", "events_outbox"
RELAY_CONCURRENCY = 6  # T14 P2 Q-3: entities relayed side by side (the worker derives its own from its pool)
SOURCES = ("identity_accounts", "storage_assets", "profile_records", "relationships_blocks", "identity_deletions",
           "safety_reports", "safety_cases", "trust_revocations")  # owner collections with pending_events (T16 P1, T17 P1)
# P2: who consumes which event type. The relay writes the consumers into each row's `todo`; a consumer leaves the
# todo when its receipt is final (consumer.py).
SUBSCRIPTIONS = {"security_notice": ("identity.method_added", "identity.method_removed", "identity.account_locked",
                                     "identity.account_unlocked", "identity.deletion_requested",
                                     "identity.deletion_cancelled"),  # T18 P3a: the two deletion notices
                 "security_state": ("identity.method_added", "identity.method_removed", "identity.account_locked",
                                    "identity.account_unlocked"),  # T15 P5
                 "safety_triage": ("moderation.report_received",),  # T19 P2 (CS-134)
                 "revocation_fanout": ("trust.revoked",)}  # T21 P3 (CS-141)
OPTIONAL = {"security_state", "safety_triage", "revocation_fanout"}  # subscribed only while its flag is on (worker sets OPTIONAL_ON)
OPTIONAL_ON: set[str] = set()


def subscribers(type_: str) -> list[str]:
    return [c for c, ts in SUBSCRIPTIONS.items() if type_ in ts and (c not in OPTIONAL or c in OPTIONAL_ON)]
PENDING = {"pending_events.event_id": {"$exists": True}}  # served by the sparse index identity.0013
CRASH_POINTS = ("acquired", "claimed", "copied_one", "copied", "cleared")
TEST_DB = re.compile(r"^tribe_(harness|probe)_[a-z0-9_]+$")


async def _contract_violation(d, ev: dict, codes: list[str], src: str, owner_id,
                              reason: str = "contract_violation") -> None:
    """T15 REQ-37: one `events_dlq` entry, consumer `relay`, reason `contract_violation`. It holds the event's ID and
    entity only if they are well-formed IDs, its type only if registered, and the finding codes (field names at
    most). No field value is stored or logged. Requeue refuses it (`dlq.requeue`); an operator discards it once the
    producer is fixed."""
    from .producer import event_id as new_event_id  # noqa: PLC0415
    eid = ev.get("event_id")
    eid = eid if isinstance(eid, str) and contracts.EVENT_ID.match(eid) else new_event_id()
    ent = owner_id if isinstance(owner_id, str) and contracts.ENTITY_ID.match(owner_id) else None
    now = _now()
    await d["events_dlq"].update_one({"_id": f"relay:{eid}"}, {"$setOnInsert": {
        "consumer": "relay", "event_id": eid, "entity_id": ent, "source": src,
        "type": ev.get("type") if ev.get("type") in contracts.REGISTRY else None,
        "reason": reason, "violations": sorted(set(codes))[:20], "attempts": 0, "state": "open",
        "at": now, "updated_at": now, "audit": []}}, upsert=True)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


async def current_fence(d) -> int:
    lease = await d[LEASES].find_one({"_id": "relay"}, {"fence": 1})
    return lease["fence"] if lease else 0


async def has_pending(d) -> bool:
    """A read only, so an idle relay never writes (the harness read-only proof needs a quiet database)."""
    for src in SOURCES:
        if await d[src].find_one(PENDING, {"_id": 1}):
            return True
    return False


async def raise_fence_floor(d, fence: int) -> int:
    n = 0
    for src in SOURCES:
        r = await d[src].update_many({**PENDING, "relay_fence": {"$lt": fence}}, {"$set": {"relay_fence": fence}})
        n += r.modified_count
    return n


async def acquire(d, holder: str, ttl_s: float) -> int | None:
    """Grant or renew the one relay lease (P3: the general lease, kind `relay`, one slot); the new fence, or None
    while another holder's lease is live. A grant raises the fence floor on every pending entity."""
    lease = await leases.grant(d, "relay", holder, ttl_s)
    if lease is None:
        return None
    await raise_fence_floor(d, lease.fence)
    return lease.fence


async def release(d, holder: str, fence: int) -> None:
    await leases.release(d, leases.Lease("relay", "relay", holder, fence))


async def lease_valid(d, fence: int) -> bool:
    return await leases.live(d, "relay", fence)


def _clear(ids: list[str]) -> list[dict]:
    """Remove the copied events; drop the empty array so the sparse index holds pending entities only."""
    # T15: an event without a string event_id can only be a contract violation, dead-lettered by this pass
    return [{"$set": {"pending_events": {"$filter": {"input": "$pending_events", "cond": {"$and": [
        {"$not": [{"$in": ["$$this.event_id", ids]}]}, {"$eq": [{"$type": "$$this.event_id"}, "string"]}]}}}}},
            {"$set": {"pending_events": {"$cond": [{"$eq": [{"$size": "$pending_events"}, 0]}, "$$REMOVE",
                                                   "$pending_events"]}}}]


async def _hook(hooks, point: str) -> None:
    fn = (hooks or {}).get(point)
    if fn:
        r = fn()
        if asyncio.iscoroutine(r):
            await r


async def relay_once(d, fence: int, *, limit: int = 200, check_lease: bool = True, hooks: dict | None = None,
                     stop=None, concurrency: int | None = None) -> dict:
    """One pass over up to `limit` pending entities. `check_lease=False` simulates a relay paused after its lease
    check, so only the entity fence can stop it. `hooks` run at the named points (tests and the crash CLI). `stop()`
    is the worker's safe point between entities (P3)."""
    stats = {"entities": 0, "moved": 0, "duplicates": 0, "cleared": 0, "stale_claim": 0, "stale_clear": 0,
             "contract_violation": 0,
             "lease_lost": 0}
    await _hook(hooks, "acquired")
    # T14 P2 (Q-3): entities are relayed side by side (each entity's own claim/copy/clear stays in order); with
    # hooks (tests and the crash CLI) the pass stays strictly one entity at a time, as before.
    gate, halted = asyncio.Semaphore(1 if hooks else (concurrency or RELAY_CONCURRENCY)), {"v": False}

    async def one(src: str, ent: dict) -> None:
        async with gate:
            if halted["v"]:
                return
            if stop is not None and await stop():  # P3: a pause or a lost heartbeat, between entities
                stats["stopped"], halted["v"] = 1, True
                return
            stats["entities"] += 1  # T14 P3: the lease is checked after the claim (below), the check that matters
            claim = await d[src].update_one({"_id": ent["_id"], "relay_fence": {"$lte": fence}},
                                            {"$set": {"relay_fence": fence}})
            if claim.matched_count == 0:
                stats["stale_claim"] += 1
                return
            await _hook(hooks, "claimed")
            if check_lease and not await lease_valid(d, fence):  # P3: never copy under a lease that ran out
                stats["lease_lost"] += 1
                halted["v"] = True
                return
            ids = []
            for ev in ent["pending_events"]:
                ids.append(ev.get("event_id"))
                ledger = ev.get("ledger") if isinstance(ev, dict) else None  # T21 P3: a revocation entry's own part
                if ledger is not None:  # it goes to trust_revocations, never into the copied event
                    ev = {k: v for k, v in ev.items() if k != "ledger"}
                cur, cls, diag = adapters.adapt(ev)  # T15 P3: an old version is adapted first (REQ-43)
                await versions.note(d, "relay", ev.get("type"), adapters.version_of(ev))  # T15 P6 (REQ-53)
                if diag and ev.get("type") not in contracts.REGISTRY:  # not a version question: REQ-37 names it
                    cur, cls, diag = ev, None, None
                if diag:  # REQ-45: held as schema_refused, the missing adapter named, no values
                    await _contract_violation(d, ev, [diag], src, ent["_id"], reason="schema_refused")
                    stats["schema_refused"] = stats.get("schema_refused", 0) + 1
                    continue
                bad = contracts.validate(cur)
                if bad:  # T15 REQ-37: dead-lettered, never copied; the owner's write committed long before
                    await _contract_violation(d, ev, bad, src, ent["_id"])
                    stats["contract_violation"] += 1
                    continue
                meta = {} if cur is ev else {"adapted_from": adapters.version_of(ev), "data_class": cls}
                ev = cur
                if ev["type"] == "trust.revoked":  # T21 P3: the ledger row first (an upsert by its ID), then the copy
                    from modules.trust import revocations  # noqa: PLC0415 - the ledger imports the producer
                    await revocations.materialize(d, ev, ledger)
                try:
                    await d[OUTBOX].insert_one({"_id": ev["event_id"], "type": ev["type"], "entity_id": ev["entity_id"],
                                                "rev": ev["rev"], "at": ev["at"], "source": src,
                                                "moved_at": _now(), "fence": fence,
                                                # T17 P2: no subscriber, no `todo` (the consumer's invariant:
                                                # `todo` exists only while non-empty; dlq.check alarms on it)
                                                **({"todo": subs} if (subs := subscribers(ev["type"])) else {}),
                                                **({"v": ev["v"]} if "v" in ev else {}), **meta})
                    stats["moved"] += 1
                except DuplicateKeyError:
                    stats["duplicates"] += 1
                if len(ids) == 1:
                    await _hook(hooks, "copied_one")
            await _hook(hooks, "copied")
            cleared = await d[src].update_one({"_id": ent["_id"], "relay_fence": fence}, _clear(ids))
            if cleared.matched_count == 0:
                stats["stale_clear"] += 1
                return
            stats["cleared"] += len(ids)
            await _hook(hooks, "cleared")

    for src in SOURCES:
        ents = await d[src].find(PENDING, {"pending_events": 1}).limit(limit).to_list(limit)
        if hooks:
            for ent in ents:
                await one(src, ent)
        else:
            await asyncio.gather(*(one(src, ent) for ent in ents))
        if halted["v"]:
            return stats
    return stats


def main(argv=None) -> int:
    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415
    from dotenv import dotenv_values  # noqa: PLC0415
    from pathlib import Path  # noqa: PLC0415

    ap = argparse.ArgumentParser(prog="events-relay")
    ap.add_argument("--db", required=True)
    ap.add_argument("--holder", required=True)
    ap.add_argument("--ttl", type=float, default=5.0)
    ap.add_argument("--limit", type=int, default=200)
    ap.add_argument("--crash-at", choices=CRASH_POINTS)
    ap.add_argument("--crash-after", type=int, default=1, help="die at the Nth time the crash point is reached")
    a = ap.parse_args(argv)
    if a.crash_at and not TEST_DB.match(a.db):
        print("refused: crash points run only on a test database")
        return 2
    url = os.environ.get("MONGO_URL") or dotenv_values(Path(__file__).resolve().parents[2] / ".env")["MONGO_URL"]
    seen = {"n": 0}

    def die():
        seen["n"] += 1
        if seen["n"] >= a.crash_after:
            os.kill(os.getpid(), signal.SIGKILL)

    async def go():
        client = AsyncIOMotorClient(url, tz_aware=True, maxPoolSize=2)
        try:
            d = client[a.db]
            fence = await acquire(d, a.holder, a.ttl)
            if fence is None:
                return {"lease": "held by another relay"}
            return {"fence": fence, **await relay_once(d, fence, limit=a.limit,
                                                        hooks={a.crash_at: die} if a.crash_at else None)}
        finally:
            client.close()
    print(json.dumps(asyncio.run(go())))
    return 0


if __name__ == "__main__":
    sys.exit(main())


def waiting_for_version(db, type_: str, version: int) -> list[str]:
    """T15 P6 (REQ-54, sync): work of (type, version) some consumer will still run: open outbox rows, and events
    still pending on their owner. Names only, no values."""
    vq = {"v": version} if version != 1 else {"$or": [{"v": 1}, {"v": {"$exists": False}}]}
    out = ["outbox:open_rows"] if db[OUTBOX].find_one({"type": type_, "todo": {"$exists": True}, **vq},
                                                      {"_id": 1}) else []
    for src in SOURCES:
        if db[src].find_one({"pending_events": {"$elemMatch": {"type": type_, "v": version}}}, {"_id": 1}):
            out.append(f"pending:{src}")
    return out
