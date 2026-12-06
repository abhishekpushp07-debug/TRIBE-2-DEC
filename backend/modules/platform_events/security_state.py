"""The `security_state` consumer (Tribe 15 P5, CS-221): feeds the projection `contracts_proj_security_state` from the
four identity.* events, through platform_contracts.projection.apply_event (newest privacy wins).

It uses the existing machinery: a `security_state` lease (leases.KINDS), receipts `security_state:<event_id>` in
events_receipts published through tasks.publish under the lease's fence, the outbox `todo`, the kind pause
(`ops pause --kind security_state`) and the scoped pause `security_state@v1`, and the DLQ for semantic failures and
`schema_refused` holds. The relay subscribes it only while the `platform.contracts_projection` flag is on (worker).

The effect (one projection compare-and-set) is idempotent and monotonic, so a crash between the effect and the
receipt, a stale attempt, or a held pause simply re-applies it on the next attempt: nothing diverges, and unlike
the notice consumer there is no call whose outcome can be unknown.
"""
from __future__ import annotations

import argparse
import asyncio
import os
import signal
from datetime import datetime, timezone

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from modules.platform_contracts import adapters, projection, versions
from modules.platform_contracts.registry import CONSUMER_CLASSES

from . import leases, tasks
from .consumer import RECEIPTS, _semantic

CONSUMER = "security_state"
KIND = CONSUMER
ACCEPTS = (1,)
VERSION = "v1"
SCOPE, CONTROL, DLQ, OUTBOX = f"{CONSUMER}@{VERSION}", "events_control", "events_dlq", "events_outbox"
FINAL = ("applied", "skipped", "failed")
CLAIM_TTL_S, ENTITY_CONCURRENCY, PER_ENTITY_PER_PASS, SCAN_PER_PASS = 30.0, 4, 50, 2000
CRASH_POINTS = ("claimed", "effect", "applied")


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
               "type": ev.get("type"), "rev": ev.get("rev", ev.get("seq")), "status": "claimed", "attempt": 0,
               "created_at": now, **mine}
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


async def _final(d, r: dict, lease, status: str, reason: str, *, hooks=None, **extra) -> str:
    ok = await tasks.publish(d, RECEIPTS, r["_id"], lease, {"status": "claimed"},
                             {"status": status, "reason": reason, "updated_at": _now(), **extra}, inc={"attempt": 1})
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


async def handle(d, ev: dict, lease: leases.Lease, *, hooks: dict | None = None, proj=None) -> str:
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
    await versions.note(d, f"consumer:{CONSUMER}", ev.get("type"), adapters.version_of(ev))  # T15 P6 (REQ-53)
    semantic = None if diag and ev.get("type") in projection.FAMILY else _semantic(cur or ev)
    if semantic:
        ok = await tasks.publish(d, RECEIPTS, r["_id"], lease, {"status": "claimed"},
                                 {"status": "dead", "reason": semantic, "updated_at": _now()})
        if not ok:
            return "stale"
        await _dlq(d, r, semantic)
        await _done(d, ev["_id"])
        return "dead_lettered"
    if diag or cur.get("v", 1) not in ACCEPTS:  # T15 REQ-45: held, the missing adapter named
        await _dlq(d, {**r, "reason": "schema_refused"}, "schema_refused", diagnosis=diag or "no_adapter")
        return await _final(d, r, lease, "skipped", "schema_refused", hooks=hooks, diagnosis=diag or "no_adapter")
    if cls not in CONSUMER_CLASSES.get(CONSUMER, ("ids_only",)):
        return await _final(d, r, lease, "skipped", "restricted_class", hooks=hooks, data_class=cls)
    if not await leases.live(d, lease.slot, lease.fence):
        return "stale"
    outcome = await projection.apply_event(proj or projection.Proj.of(d), cur, cls)
    await _hook(hooks, "effect")  # between the projection's compare-and-set and the receipt
    extra = {"data_class": cls} if cls != "ids_only" else {}
    return await _final(d, r, lease, "applied", outcome, hooks=hooks, **extra)


async def consume_once(d, lease: leases.Lease | str, *, limit: int = 1000, ttl: float = CLAIM_TTL_S,
                       hooks: dict | None = None, concurrency: int | None = None, stop=None) -> dict:
    """One pass: open rows in order per entity by rev, entities side by side. Given a holder name, it takes the
    lease for the pass and releases it after (so a rebuild can take it between passes). `stop()` is checked between
    rows: the worker yields to the security notices (see worker.projection_step)."""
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


def main(argv=None) -> int:
    """Test and crash CLI: one pass; `--crash-at effect` kills this process (SIGKILL) after the projection's
    compare-and-set and before the receipt."""
    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True)
    ap.add_argument("--crash-at", choices=CRASH_POINTS)
    ap.add_argument("--crash-after", type=int, default=1)
    ap.add_argument("--ttl", type=float, default=2.0)
    a = ap.parse_args(argv)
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
    from dotenv import load_dotenv
    from pathlib import Path
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    raise SystemExit(main())

