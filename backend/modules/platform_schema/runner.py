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


HANDLERS = {"expand": _expand}


async def run_one(d, m: Migration) -> dict:
    attempt = await ledger.claim(d, m.id)
    if attempt is None:
        return {"id": m.id, "state": (await ledger.get(d, m.id) or {}).get("state"), "skipped": "not claimable"}
    if m.kind == "index" and m.baseline:
        return await _adopt(d, m, attempt)
    return await HANDLERS[m.kind](d, m, attempt)


def _blocked_by(m: Migration, migs: tuple[Migration, ...], states: dict) -> str | None:
    for e in migs:
        if e.id == m.id:
            return None
        if e.owner == m.owner and states.get(e.id) != "completed":
            return e.id
    return None


async def run(d, only: str | None = None, auto: bool = False) -> list[dict]:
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
        r = await run_one(d, m)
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
