"""The one migration runner (Tribe 10, REQ-2, REQ-7, REQ-23). Nothing else runs a migration.

- **Order:** a migration runs only after every earlier migration of its owner is `completed`.
- **Fence:** each run claims a new attempt (`ledger.claim`). Every step is recorded under that attempt only.
- **expand:** MongoDB has no DDL, so releasing the expand is the code change itself. Running it records the added
  fields and their defaults in the ledger.
- **index, baseline:** adopt an index the app already creates at start (REQ-7). The runner checks that it exists
  with the declared keys and options, and records it. It never builds, drops or rebuilds one. If the app hasn't
  created it yet, the record goes back to `planned` and the next run adopts it.
- **contract:** never from `run` and never automatic (D-39 §4). It runs only through the contract command, which
  checks its proofs (P5).
"""
from __future__ import annotations

import time

from . import ledger
from .registry import discover
from .spec import Migration

OPTION_KEYS = ("unique", "partialFilterExpression", "expireAfterSeconds")


def _same_index(info: dict, m: Migration) -> str | None:
    want_keys = [tuple(k) for k in m.index.keys]
    want = {k: v for k, v in m.index.options.items() if k in OPTION_KEYS}
    for name, spec in info.items():
        if [tuple(k) for k in spec["key"]] == want_keys and {k: spec[k] for k in OPTION_KEYS if k in spec} == want:
            return name
    return None


async def _adopt(d, m: Migration, attempt: int) -> dict:
    name = _same_index(await d[m.collection].index_information(), m)
    if name is None:
        await ledger.finish(d, m.id, attempt, "planned", waiting="the app has not created this index yet; never built here")
        return {"id": m.id, "state": "planned", "adopted": False}
    await ledger.finish(d, m.id, attempt, "completed", adopted=True, index_name=name, rebuilt=False)
    return {"id": m.id, "state": "completed", "adopted": True, "index_name": name}


async def _expand(d, m: Migration, attempt: int) -> dict:
    adds = [{"field": f.name, "type": f.type, "default": f.default} for f in m.adds]
    await ledger.finish(d, m.id, attempt, "completed", adds=adds)
    return {"id": m.id, "state": "completed", "adds": [a["field"] for a in adds]}


def pending(m: Migration) -> dict:
    """Documents still below the target version (a missing schema_v is 0)."""
    return {"$or": [{"schema_v": {"$exists": False}}, {"schema_v": {"$lt": m.v_to}}]}


async def replication_lag(d) -> str | float:
    """Seconds behind the primary on a replica set; "n/a" on a standalone server (D-39 §1: never faked)."""
    hello = await d.client.admin.command("hello")
    if "setName" not in hello:
        return "n/a (standalone)"
    st = await d.client.admin.command("replSetGetStatus")
    prim = next((x["optimeDate"] for x in st["members"] if x["stateStr"] == "PRIMARY"), None)
    lags = [(prim - x["optimeDate"]).total_seconds() for x in st["members"] if prim and x["stateStr"] == "SECONDARY"]
    return max(lags, default=0.0)


async def _backfill(d, m: Migration, attempt: int, budget_ms: float | None = None, lag_budget_s: float = 10.0) -> dict:
    """REQ-8..REQ-12. One window at a time, in `_id` order after the checkpoint:
    1. read the next `window` IDs (the offered set);
    2. one conditional update over them: only documents still below the target, computed from the current
       document by the pipeline, so a live write made since always wins (accepted = matched, completed = modified,
       rejected = offered - accepted);
    3. record the checkpoint and counts under this attempt only; a stale attempt stops here;
    4. at the boundary: honour a pause request, then check the health signals (probe latency, replication lag).
    """
    budget = m.budget_ms if budget_ms is None else budget_ms
    coll = d[m.collection]
    rec = await ledger.get(d, m.id)
    after, windows = rec.get("checkpoint"), 0
    while True:
        q = {"_id": {"$gt": after}} if after is not None else {}
        ids = [x["_id"] async for x in coll.find(q, {"_id": 1}).sort("_id", 1).limit(m.window)]
        if not ids:
            left = await coll.count_documents(pending(m))
            state = "completed" if left == 0 else "failed"
            if not await ledger.finish(d, m.id, attempt, state, remaining=left, windows_this_attempt=windows):
                return {"id": m.id, "state": "stale", "stopped_at": after}
            return {"id": m.id, "state": state, "remaining": left}
        r = await coll.update_many({"$and": [{"_id": {"$in": ids}}, pending(m)]}, list(m.compute))
        counts = {"offered": len(ids), "accepted": r.matched_count, "completed": r.modified_count,
                  "rejected": len(ids) - r.matched_count}
        if not await ledger.advance(d, m.id, attempt, checkpoint=ids[-1], counts=counts):
            return {"id": m.id, "state": "stale", "stopped_at": after}  # another attempt owns the run now
        after, windows = ids[-1], windows + 1
        now = await ledger.get(d, m.id)
        if now.get("pause_requested"):
            await ledger.finish(d, m.id, attempt, "paused", paused_by={"signal": "operator"})
            return {"id": m.id, "state": "paused", "by": "operator", "checkpoint": after}
        t0 = time.perf_counter()
        await coll.find_one({"_id": {"$gt": after}}, {"_id": 1})  # the probe query: the shape callers use
        probe_ms = (time.perf_counter() - t0) * 1000
        lag = await replication_lag(d)
        tripped = ("probe_latency_ms", round(probe_ms, 2), budget) if probe_ms > budget else \
            ("replication_lag_s", lag, lag_budget_s) if isinstance(lag, float) and lag > lag_budget_s else None
        if tripped:
            await ledger.finish(d, m.id, attempt, "paused", paused_by={"signal": tripped[0], "value": tripped[1],
                                                                      "budget": tripped[2]})
            return {"id": m.id, "state": "paused", "by": tripped[0], "checkpoint": after}
        if windows == 1:
            await ledger.advance(d, m.id, attempt, health={"probe_ms": round(probe_ms, 2), "budget_ms": budget,
                                                           "replication_lag": lag})


HANDLERS = {"expand": _expand, "backfill": _backfill}


async def run_one(d, m: Migration, states: tuple[str, ...] = ("planned", "failed"), **kw) -> dict:
    """A paused run is resumed only by the operator (`resume`), never by `run` or the startup runner."""
    attempt = await ledger.claim(d, m.id, states)
    if attempt is None:
        return {"id": m.id, "state": (await ledger.get(d, m.id) or {}).get("state"), "skipped": "not claimable"}
    if m.kind == "index" and m.baseline:
        return await _adopt(d, m, attempt)
    return await HANDLERS[m.kind](d, m, attempt, **kw) if kw else await HANDLERS[m.kind](d, m, attempt)


async def resume(d, m: Migration, **kw) -> dict:
    """REQ-11: continue from the checkpoint under a new attempt. A worker that died while `running` is resumed the
    same way: its attempt is fenced off, so a late step from it can't move the checkpoint."""
    return await run_one(d, m, ("paused", "failed", "running"), **kw)


def _blocked_by(m: Migration, migs: tuple[Migration, ...], states: dict) -> str | None:
    for e in migs:
        if e.id == m.id:
            return None
        if e.owner == m.owner and states.get(e.id) != "completed":
            return e.id
    return None


async def run(d, only: str | None = None, auto: bool = False, **kw) -> list[dict]:
    """Run every pending migration in order, or just `only`. `auto` is the startup runner."""
    migs = discover()
    await ledger.sync(d, migs)
    states = {r["_id"]: r["state"] for r in await ledger.records(d)}
    out = []
    for m in migs:
        if (only and m.id != only) or states.get(m.id) == "completed":
            continue
        if m.kind == "contract":
            out.append({"id": m.id, "state": states.get(m.id), "skipped": "a contract runs only through the contract command"})
            continue
        if m.kind not in HANDLERS and not (m.kind == "index" and m.baseline):
            out.append({"id": m.id, "state": states.get(m.id), "skipped": f"no handler for {m.kind} yet"})
            continue
        wait = None if m.baseline else _blocked_by(m, migs, states)  # a baseline records a fact of app start
        if wait:
            out.append({"id": m.id, "state": states.get(m.id), "skipped": f"waits for {wait}"})
            continue
        r = await run_one(d, m, **(kw if m.kind == "backfill" else {}))
        states[m.id] = r["state"]
        out.append(r)
    return out


def plan(migs: tuple[Migration, ...], records: list[dict]) -> list[dict]:
    states = {r["_id"]: r["state"] for r in records}
    return [{"id": m.id, "kind": m.kind, "owner": m.owner, "collection": m.collection,
             "schema_v": f"{m.v_from}->{m.v_to}", "state": states.get(m.id, "unrecorded"),
             "action": ("adopt existing index (never built)" if m.baseline else
                        "record added fields" if m.kind == "expand" else
                        "contract command only, with its 3 proofs" if m.kind == "contract" else m.kind)}
            for m in migs if states.get(m.id) != "completed"]
