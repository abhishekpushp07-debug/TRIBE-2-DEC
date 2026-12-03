"""P1 database probes: topology, transactions, uniqueness races and conditional capacity (REQ-4..6).

All work happens in the run's `tribe_probe_*` database. Races use 50 truly concurrent Motor operations.
"""
from __future__ import annotations

import asyncio

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import DuplicateKeyError, OperationFailure

from . import routes
from .common import BLOCKED, OBSERVED, capability, probe_db_name

RACERS, CAPACITY, REPS = 50, 10, 20


async def transaction_probe(client, db_name: str) -> dict:
    """Commit and rollback of a real multi-document transaction. Returns canonical facts."""
    coll = client[probe_db_name(db_name)]["txn"]
    await coll.insert_one({"_id": "seed"})
    out = {"commit": False, "rollback": False, "error_code": None}
    try:
        async with await client.start_session() as s:
            async with s.start_transaction():
                await coll.insert_many([{"_id": "c1"}, {"_id": "c2"}], session=s)
        out["commit"] = await coll.count_documents({"_id": {"$in": ["c1", "c2"]}}) == 2
        async with await client.start_session() as s:
            s.start_transaction()
            await coll.insert_one({"_id": "r1"}, session=s)
            await s.abort_transaction()
        out["rollback"] = await coll.count_documents({"_id": "r1"}) == 0
    except OperationFailure as e:
        out["error_code"] = e.code
    return out


# Fixed collections, reps separated by a `rep` key: few files, because the preview mongod has a soft limit of
# 1024 open files and an earlier version (one collection per rep) crashed it (U-02 evidence).
async def unique_race(db, rep: int) -> int:
    coll = db["uniq"]
    await coll.create_index([("rep", 1), ("owner", 1), ("key", 1)], unique=True)

    async def one(i):
        try:
            await coll.insert_one({"rep": rep, "owner": "ACTOR_02", "key": "TRIBE_01", "n": i})
            return 1
        except DuplicateKeyError:
            return 0
    return sum(await asyncio.gather(*(one(i) for i in range(RACERS))))


async def partial_unique_race(db, rep: int) -> tuple[int, int]:
    coll = db["current"]
    await coll.create_index([("rep", 1), ("owner", 1)], unique=True, partialFilterExpression={"current": True})

    async def one(i, current):
        try:
            await coll.insert_one({"rep": rep, "owner": "ACTOR_02", "campus": f"CAMPUS_{i}", "current": current})
            return 1
        except DuplicateKeyError:
            return 0
    winners = sum(await asyncio.gather(*(one(i, True) for i in range(RACERS))))
    history = sum(await asyncio.gather(*(one(i, False) for i in range(5))))  # non-current rows are unrestricted
    current = await coll.count_documents({"rep": rep, "owner": "ACTOR_02", "current": True})
    return (winners if winners == current else -1), history


async def capacity_race(db, rep: int) -> tuple[int, int]:
    coll = db["seats"]
    eid = f"EVENT_{rep:02d}"
    await coll.insert_one({"_id": eid, "taken": 0, "capacity": CAPACITY})

    async def one(i):
        r = await coll.update_one({"_id": eid, "$expr": {"$lt": ["$taken", "$capacity"]}},
                                  {"$inc": {"taken": 1}})
        return r.modified_count
    ok = sum(await asyncio.gather(*(one(i) for i in range(RACERS))))
    final = (await coll.find_one({"_id": eid}))["taken"]
    return ok, final


async def naive_capacity_control(db) -> int:
    """Control: an unguarded read-then-write must overshoot, proving the race is real and the probe can see it."""
    coll = db["seats"]
    await coll.delete_one({"_id": "EVENT_01"})
    await coll.insert_one({"_id": "EVENT_01", "taken": 0})

    async def one(i):
        doc = await coll.find_one({"_id": "EVENT_01"})
        await asyncio.sleep(0)
        if doc["taken"] < CAPACITY:
            await coll.update_one({"_id": "EVENT_01"}, {"$inc": {"taken": 1}})
            return 1
        return 0
    return sum(await asyncio.gather(*(one(i) for i in range(RACERS))))


async def run_db_probes(ctx, db_name: str) -> str:
    client = AsyncIOMotorClient(ctx.env["MONGO_URL"], maxPoolSize=RACERS + 10)
    try:
        db = client[probe_db_name(db_name)]
        info = await client.server_info()
        topo = await routes.topology(client)
        txn = await transaction_probe(client, db_name)
        capability(ctx, "U-02", "server version and topology (preview)", OBSERVED,
                   f"MongoDB {info['version']}, {topo}", facts={"version": info["version"], "topology": topo})
        txn_ok = txn["commit"] and txn["rollback"]
        capability(ctx, "U-01", "multi-document transactions (preview)", OBSERVED if txn_ok else BLOCKED,
                   "commit and rollback work" if txn_ok else f"refused by the server (code {txn['error_code']})",
                   fallback="" if txn_ok else "D-01: single-document atomic write + embedded pending_events "
                                              "outbox moved by a fenced relay (decision 0005)", facts=txn)
        derived = routes.derived_transactions(topo, info["version"])
        assert derived == txn_ok, "facts route derivation disagrees with the real transaction probe"

        results = {"unique": [], "partial_unique": [], "partial_history": [], "capacity_ok": [], "capacity_final": []}
        for rep in range(REPS):
            results["unique"].append(await unique_race(db, rep))
            w, h = await partial_unique_race(db, rep)
            results["partial_unique"].append(w)
            results["partial_history"].append(h)
            ok, final = await capacity_race(db, rep)
            results["capacity_ok"].append(ok)
            results["capacity_final"].append(final)
        naive = await naive_capacity_control(db)
        assert naive > CAPACITY, f"control: unguarded writes did not overshoot ({naive}); the race probe is blind"
        violations = (sum(x != 1 for x in results["unique"]) + sum(x != 1 for x in results["partial_unique"])
                      + sum(x != 5 for x in results["partial_history"])
                      + sum(x != CAPACITY for x in results["capacity_ok"])
                      + sum(x != CAPACITY for x in results["capacity_final"]))
        facts = {"reps": REPS, "racers": RACERS, "capacity": CAPACITY, "violations": violations,
                 "unique_winners_per_rep": list(results["unique"]),
                 "partial_unique_current_per_rep": list(results["partial_unique"]),
                 "capacity_successes_per_rep": list(results["capacity_ok"]),
                 "capacity_final_per_rep": list(results["capacity_final"]),
                 "control_unguarded_successes": naive}
        ctx.extra["db_invariants"] = facts
        label = OBSERVED if violations == 0 else BLOCKED
        capability(ctx, "U-03", "unique, partial-unique and conditional-capacity races", label,
                   f"{REPS} reps x {RACERS} racers: unique 1 winner, partial-unique 1 current, capacity exactly "
                   f"{CAPACITY}; violations {violations}", facts=facts,
                   fallback="" if violations == 0 else "serialize through a single-document counter")
        assert violations == 0, f"{violations} invariant violation(s)"
        return (f"MongoDB {info['version']} {topo}; transactions {'yes' if txn_ok else 'refused'}; "
                f"{REPS}x3 races x {RACERS}: 0 violations; unguarded control overshot to {naive}/{CAPACITY}")
    finally:
        client.close()
