"""The `revocation_fanout` consumer (Tribe 21 P3, CS-141; REQ-196, REQ-197; JRN-134; Q-3, Q-4, Q-6; D-98).

It takes `trust.revoked` (one per `trust_revocations` entry, see `modules.trust.revocations`) and invalidates the
derived stores registered with it (`STORES`), then marks the entry applied with its lag. It uses the existing
machinery exactly as `safety_triage` (T19 P2) and `security_state` (T15 P5) do:
- a `revocation_fanout` lease (leases.KINDS, one slot);
- receipts `revocation_fanout:<event_id>` in events_receipts, published through tasks.publish under the lease's fence;
- the outbox `todo`; the kind pause (`ops pause --kind revocation_fanout`) and the scoped pause `revocation_fanout@v1`;
- the DLQ for semantic failures (`unknown_type`, `bad_shape`, `missing_entity`) and `schema_refused` holds;
- replay through `ops replay --consumer revocation_fanout`.

The relay subscribes it only while the `trust.revocation_fanout` flag is on (worker; preview on, production off).

**Derived stores.** Registered: `storage_read_grants` (`platform_storage.reads.revoke_for`). Not registered, on
purpose (`NOT_REGISTERED`): the `security_state` projection, whose rows (lock state, method count, audience class)
no revocation cause changes; and card or ETag caches, because none exists (a card and its ETag are computed per
request from `profile_rev`, `policy_epoch` and the viewer's class).

**Never on the read path.** Canonical reads decide from the live documents, so they deny at once whatever this
consumer is doing (paused, stalled, behind or dead-lettered). This consumer only ends derived state early.

**Idempotent.** Every write is a compare-and-set: a grant is revoked only while not revoked, and the entry's
`applied.<consumer>` and `lag_ms.<consumer>` are set only while unset. A kill between any durable write and the
receipt is finished by the next attempt with nothing written twice (Q-6).

**Lag (REQ-197).** Per consumer, from the ledger `at` to `applied`. `lag()` gives the current lag (the oldest entry
still open for this consumer) and `ops status` shows it with the recent p50/p95. `watch_lag()` raises one scrubbed
alarm (`revocation lag alarm: consumer <name> lag_s=<n>`) when the current lag passes `LAG_ALARM_S` (5 min) and
clears it once: both are compare-and-sets on its `events_control` row, so an episode fires and clears once
whichever worker sees it. Idle (nothing open), it only reads.
"""
from __future__ import annotations

import argparse
import asyncio
import importlib
import logging
import os
import signal
from datetime import datetime, timezone

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from modules.platform_contracts import adapters, versions
from modules.platform_contracts.registry import CONSUMER_CLASSES

from . import leases, tasks
from .consumer import RECEIPTS

CONSUMER = "revocation_fanout"
KIND = CONSUMER
TYPE = "trust.revoked"
ACCEPTS = (1,)
VERSION = "v1"
SCOPE, CONTROL, DLQ, OUTBOX = f"{CONSUMER}@{VERSION}", "events_control", "events_dlq", "events_outbox"
LEDGER = "trust_revocations"  # modules.trust.revocations owns it; read and marked only through its functions
ALARM = f"alarm:revocation_lag:{CONSUMER}"  # the lag alarm's episode, in events_control (no `paused` field)
FINAL = ("applied", "skipped", "failed")
CLAIM_TTL_S, ENTITY_CONCURRENCY, PER_ENTITY_PER_PASS, SCAN_PER_PASS = 30.0, 4, 50, 2000
LAG_ALARM_S = 300.0  # REQ-197: over 5 minutes
STORES = {"storage_read_grants": ("modules.platform_storage.reads", "revoke_for")}
NOT_REGISTERED = {"security_state": "not affected: its rows hold lock state, method count and audience class only",
                  "card_etag_cache": "none exists: cards and ETags are computed per request"}
CRASH_POINTS = ("claimed", "storage_read_grants", "ledger_applied", "applied")
log = logging.getLogger("platform_events")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def _open(now: datetime) -> dict:
    return {"todo": CONSUMER, "$or": [{"due_at": {"$exists": False}}, {"due_at": {"$lte": now}}]}


async def has_todo(d) -> bool:
    return await d[OUTBOX].find_one(_open(_now()), {"_id": 1}) is not None


async def paused(d) -> bool:
    """A read only: the kind pause or this version's scoped pause."""
    return await d[CONTROL].find_one({"_id": {"$in": [KIND, f"consumer:{SCOPE}"]}, "paused": True},
                                     {"_id": 1}) is not None


async def _done(d, event_id: str) -> None:
    await d[OUTBOX].update_one({"_id": event_id, "todo": CONSUMER}, [
        {"$set": {"todo": {"$filter": {"input": "$todo", "cond": {"$ne": ["$$this", CONSUMER]}}}}},
        {"$set": {"todo": {"$cond": [{"$eq": [{"$size": "$todo"}, 0]}, "$$REMOVE", "$todo"]}}}])


async def _hook(hooks, point: str) -> None:
    fn = (hooks or {}).get(point)
    if fn:
        r = fn()
        if asyncio.iscoroutine(r):
            await r


async def _claim(d, ev: dict, lease: leases.Lease, now: datetime) -> tuple[str, dict | None]:
    rid = f"{CONSUMER}:{ev['_id']}"
    mine = {"holder": lease.holder, "lease": lease.slot, "claim": lease.fence, "updated_at": now, "version": VERSION}
    try:
        doc = {"_id": rid, "consumer": CONSUMER, "event_id": ev["_id"], "entity_id": ev.get("entity_id"),
               "type": ev.get("type"), "rev": ev.get("rev"), "status": "claimed", "attempt": 0, "created_at": now,
               **mine}
        await d[RECEIPTS].insert_one(doc)
        return "mine", doc
    except DuplicateKeyError:
        cur = await d[RECEIPTS].find_one({"_id": rid})
    if cur["status"] in FINAL:
        return "final", cur
    if cur["status"] == "dead":
        return "dead", cur
    owner = (cur.get("lease"), cur.get("claim"))
    if cur["status"] == "claimed" and (owner == (lease.slot, lease.fence) or (
            owner[0] and await leases.live(d, owner[0], owner[1]))):
        return "busy", None
    if cur["status"] == "retry" and cur.get("next_at") and _utc(cur["next_at"]) > now:
        return "busy", None
    took = await d[RECEIPTS].find_one_and_update(  # the effect is idempotent: a stale or crashed claim is retaken
        {"_id": rid, "status": cur["status"], "lease": cur.get("lease"), "claim": cur.get("claim")},
        {"$set": {**mine, "status": "claimed"}, "$unset": {"stranded": ""}}, return_document=ReturnDocument.AFTER)
    return ("mine", took) if took else ("busy", None)


async def _final(d, r: dict, lease, status: str, reason: str, *, hooks=None) -> str:
    ok = await tasks.publish(d, RECEIPTS, r["_id"], lease, {"status": "claimed"},
                             {"status": status, "reason": reason, "updated_at": _now()}, inc={"attempt": 1})
    if not ok:
        return "stale"  # the next attempt re-applies the (idempotent) effect and publishes
    await _hook(hooks, "applied")
    await _done(d, r["event_id"])
    return status


async def _dlq(d, r: dict, reason: str, diagnosis: str | None = None) -> None:
    now = _now()
    await d[DLQ].update_one({"_id": r["_id"]}, {"$setOnInsert": {
        "consumer": CONSUMER, "event_id": r["event_id"], "entity_id": r.get("entity_id"), "type": r.get("type"),
        "reason": reason, "state": "open", "at": now, "audit": [], **({"diagnosis": diagnosis} if diagnosis else {})},
        "$set": {"attempts": r.get("attempt", 0), "updated_at": now}}, upsert=True)


async def _dead(d, r: dict, lease, reason: str) -> str:
    ok = await tasks.publish(d, RECEIPTS, r["_id"], lease, {"status": "claimed"},
                             {"status": "dead", "reason": reason, "updated_at": _now()})
    if not ok:
        return "stale"
    await _dlq(d, r, reason)
    await _done(d, r["event_id"])
    return "dead_lettered"


def _semantic(ev: dict) -> str | None:
    if ev.get("type") != TYPE:
        return "unknown_type"
    if not (isinstance(ev.get("entity_id"), str) and type(ev.get("rev")) is int and isinstance(ev.get("at"), datetime)):
        return "bad_shape"
    return None


async def apply(d, rid: str, *, hooks: dict | None = None) -> dict | None:
    """The effect: every registered store, then the entry's applied mark and lag (each once). None: no entry."""
    from modules.trust import revocations  # noqa: PLC0415 - trust owns the ledger
    row = await revocations.get(d, rid)
    if row is None:
        return None
    out = {}
    for name, (mod, fn) in STORES.items():
        out[name] = await getattr(importlib.import_module(mod), fn)(d, row)
        await _hook(hooks, name)
    now = _now()
    lag_ms = max(0, int((now - _utc(row["at"])).total_seconds() * 1000))
    await revocations.mark_applied(d, rid, CONSUMER, now, lag_ms)
    await _hook(hooks, "ledger_applied")
    return out


async def handle(d, ev: dict, lease: leases.Lease, *, hooks: dict | None = None) -> str:
    if await paused(d):
        return "paused"
    kind, r = await _claim(d, ev, lease, _now())
    if kind == "busy":
        return "busy"
    if kind == "final":
        await _done(d, ev["_id"])
        return "already"
    if kind == "dead":
        await _dlq(d, r, r.get("reason", "unknown"))
        await _done(d, ev["_id"])
        return "dead_lettered"
    await _hook(hooks, "claimed")
    cur, cls, diag = adapters.as_current(ev)
    await versions.note(d, f"consumer:{CONSUMER}", ev.get("type"), adapters.version_of(ev))
    semantic = None if diag else _semantic(cur or ev)
    if semantic:
        return await _dead(d, r, lease, semantic)
    if diag or cur.get("v", 1) not in ACCEPTS:
        await _dlq(d, {**r, "reason": "schema_refused"}, "schema_refused", diagnosis=diag or "no_adapter")
        return await _final(d, r, lease, "skipped", "schema_refused", hooks=hooks)
    if cls not in CONSUMER_CLASSES.get(CONSUMER, ("ids_only",)):
        return await _final(d, r, lease, "skipped", "restricted_class", hooks=hooks)
    if not await leases.live(d, lease.slot, lease.fence):
        return "stale"
    if await apply(d, cur["entity_id"], hooks=hooks) is None:
        return await _dead(d, r, lease, "missing_entity")
    return await _final(d, r, lease, "applied", "invalidated", hooks=hooks)


async def consume_once(d, lease: leases.Lease | str, *, limit: int = 1000, ttl: float = CLAIM_TTL_S,
                       hooks: dict | None = None, concurrency: int | None = None, stop=None) -> dict:
    """One pass: open rows in order per entity, entities side by side. Given a holder name, it takes the lease for
    the pass and releases it after. `stop()` is checked between rows (the worker yields to notices)."""
    stats: dict[str, int] = {}
    own = isinstance(lease, str)
    if own:
        lease = await leases.grant(d, KIND, lease, ttl)
        if lease is None:
            return {"no_lease": 1}
    try:
        await tasks.sweep(d, KIND)
        if await paused(d):
            return {"paused": 1}
        rows = d[OUTBOX].find(_open(_now())).sort([("entity_id", 1), ("rev", 1)]).limit(SCAN_PER_PASS)
        groups: dict[str, list] = {}
        n = 0
        async for ev in rows:
            g = groups.setdefault(str(ev.get("entity_id")), [])
            if len(g) >= PER_ENTITY_PER_PASS:
                continue
            if n >= limit:
                break
            g.append(ev)
            n += 1
        gate, halted = asyncio.Semaphore(1 if hooks else (concurrency or ENTITY_CONCURRENCY)), {"v": False}

        async def entity(evs):
            async with gate:
                for ev in evs:
                    if halted["v"] or (stop is not None and await stop()):
                        halted["v"] = True
                        return
                    out = await handle(d, ev, lease, hooks=hooks)
                    stats[out] = stats.get(out, 0) + 1
        await asyncio.gather(*(entity(g) for g in groups.values()))
        if halted["v"]:
            stats["yielded"] = 1
    finally:
        if own:
            await leases.release(d, lease)
    return stats


# ------------------------------------------------------------------------------------- lag and its alarm (REQ-197)
async def lag(d, now: datetime | None = None) -> dict:
    """The current lag: from the ledger time of the oldest entry still open for this consumer. Reads only."""
    now = now or _now()
    oldest = await d[OUTBOX].find_one({"todo": CONSUMER}, {"at": 1}, sort=[("at", 1)])
    return {"current_s": round((now - _utc(oldest["at"])).total_seconds(), 3) if oldest else 0.0,
            "open": await d[OUTBOX].count_documents({"todo": CONSUMER}) if oldest else 0}


async def watch_lag(d, now: datetime | None = None, threshold_s: float | None = None) -> str | None:
    """One check: 'fired' on the episode's start, 'cleared' on its end (each a compare-and-set won once), else None.
    Writes only on those two edges."""
    now, th = now or _now(), LAG_ALARM_S if threshold_s is None else threshold_s
    cur = (await lag(d, now))["current_s"]
    doc = await d[CONTROL].find_one({"_id": ALARM}, {"active": 1})
    active = bool(doc and doc.get("active"))
    if cur > th and not active:
        try:
            r = await d[CONTROL].update_one({"_id": ALARM, "active": {"$ne": True}},
                                           {"$set": {"active": True, "since": now, "lag_s": int(cur), "threshold_s": th},
                                            "$inc": {"fired": 1}}, upsert=True)
        except DuplicateKeyError:
            return None  # another worker opened this episode
        if r.modified_count or r.upserted_id is not None:
            log.warning("revocation lag alarm: consumer %s lag_s=%d", CONSUMER, int(cur))
            return "fired"
    elif cur <= th and active:
        r = await d[CONTROL].update_one({"_id": ALARM, "active": True},
                                       {"$set": {"active": False, "cleared_at": now}, "$inc": {"cleared": 1}})
        if r.modified_count:
            log.info("revocation lag alarm cleared: consumer %s", CONSUMER)
            return "cleared"
    return None


def main(argv=None) -> int:
    """Test and crash CLI: one pass; `--crash-at storage_read_grants` kills this process (SIGKILL) right after that
    durable write and before the receipt. Test databases only."""
    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415

    from .relay import TEST_DB  # noqa: PLC0415
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True)
    ap.add_argument("--crash-at", choices=CRASH_POINTS)
    ap.add_argument("--crash-after", type=int, default=1)
    ap.add_argument("--ttl", type=float, default=2.0)
    a = ap.parse_args(argv)
    if not TEST_DB.match(a.db):
        print("refused: the fanout CLI runs only on a test database")
        return 2
    seen = {"n": 0}

    def crash():
        seen["n"] += 1
        if seen["n"] >= a.crash_after:
            os.kill(os.getpid(), signal.SIGKILL)
    hooks = {a.crash_at: crash} if a.crash_at else None

    async def run():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)
        try:
            print(await consume_once(client[a.db], "crash-cli", ttl=a.ttl, hooks=hooks))
        finally:
            client.close()
    asyncio.run(run())
    return 0


if __name__ == "__main__":
    from pathlib import Path

    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    raise SystemExit(main())
