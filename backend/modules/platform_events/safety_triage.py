"""The `safety_triage` consumer (Tribe 19 P2, CS-134; REQ-133/134; D-72). It feeds `moderation.report_received`
into the safety cases through `modules.safety.cases.apply`, which owns `safety_cases` and `safety_case_versions`.

It uses the existing machinery, exactly as `security_state` (T15 P5) does:
- a `safety_triage` lease (leases.KINDS);
- receipts `safety_triage:<event_id>` in events_receipts, published through tasks.publish under the lease's fence;
- the outbox `todo`;
- the kind pause (`ops pause --kind safety_triage`) and the scoped pause `safety_triage@v1`;
- the DLQ for semantic failures (`unknown_type`, `bad_shape`, `missing_entity`) and `schema_refused` holds;
- replay through `ops replay`, as for any consumer.

The relay subscribes it only while the `safety.triage` flag is on (worker). Idle, it only reads.

The effect is idempotent: every safety write is a compare-and-set or a deterministic insert. A kill between any
durable write and the receipt is finished by the next attempt with no duplicate case, link, version or count
(REQ-134, Q-6). Receipts and logs carry IDs, types, revs, states and counts only; the note is never read.
"""
from __future__ import annotations

import argparse
import asyncio
import os
import signal
from datetime import datetime, timezone

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from modules.platform_contracts import adapters, versions
from modules.platform_contracts.registry import CONSUMER_CLASSES

from . import leases, tasks
from .consumer import RECEIPTS

CONSUMER = "safety_triage"
KIND = CONSUMER
TYPE = "moderation.report_received"
ACCEPTS = (1,)
VERSION = "v1"
SCOPE, CONTROL, DLQ, OUTBOX = f"{CONSUMER}@{VERSION}", "events_control", "events_dlq", "events_outbox"
FINAL = ("applied", "skipped", "failed")
CLAIM_TTL_S, ENTITY_CONCURRENCY, PER_ENTITY_PER_PASS, SCAN_PER_PASS = 30.0, 4, 50, 2000
CRASH_POINTS = ("claimed", "case_create", "case_attach", "version", "report_link", "applied")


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


async def handle(d, ev: dict, lease: leases.Lease, *, hooks: dict | None = None) -> str:
    from modules.safety import cases  # noqa: PLC0415 - safety owns the cases; this is the framework half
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
    outcome = await cases.apply(d, cur["entity_id"], hooks=hooks)
    if outcome == "missing":
        return await _dead(d, r, lease, "missing_entity")
    return await _final(d, r, lease, "skipped" if outcome == "unresolved" else "applied", outcome, hooks=hooks)


async def consume_once(d, lease: leases.Lease | str, *, limit: int = 1000, ttl: float = CLAIM_TTL_S,
                       hooks: dict | None = None, concurrency: int | None = None, stop=None) -> dict:
    """One pass: open rows in order per entity by rev, entities side by side. Given a holder name, it takes the
    lease for the pass and releases it after. `stop()` is checked between rows (the worker yields to notices)."""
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
    """Test and crash CLI: one pass; `--crash-at case_attach` kills this process (SIGKILL) right after that durable
    write and before the receipt. Test databases only."""
    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415

    from .relay import TEST_DB  # noqa: PLC0415
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True)
    ap.add_argument("--crash-at", choices=CRASH_POINTS)
    ap.add_argument("--crash-after", type=int, default=1)
    ap.add_argument("--ttl", type=float, default=2.0)
    a = ap.parse_args(argv)
    if not TEST_DB.match(a.db):
        print("refused: the triage CLI runs only on a test database")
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
