"""Probe checks registered into the Tribe harness (backend/tests/harness/checks.py imports these lists).

Each check returns a short detail or raises like any harness check. Capability findings go to the run file
as canonical rows via `common.capability()`. The probe database is `tribe_probe_<run-suffix>`, dropped by
the final check `probe.cleanup` even when earlier checks failed.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import httpx
from fastapi import FastAPI

from . import routes, tokens
from .common import PROBE_DB_PREFIX, probe_db_name, run_suffix

WRITE = ("synthetic-write",)


def probe_db(ctx):
    """The run's probe database (pymongo, sync)."""
    return ctx.mongo[probe_db_name(PROBE_DB_PREFIX + run_suffix(ctx.run_id))]


def probe_app() -> FastAPI:
    app = FastAPI()
    app.include_router(routes.router, include_in_schema=False)
    return app


def asgi(app) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://probe.invalid")


# ---------------------------------------------------------------- P0
async def probe_token_gate(ctx):
    db = probe_db(ctx)
    routes.facts_limiter.__init__()  # fresh window for this in-process app
    async with asgi(probe_app()) as c:
        h = routes.TOKEN_HEADER
        fresh = tokens.mint(db, 60)
        expired = tokens.mint(db, 60, expires_at=datetime.now(timezone.utc) - timedelta(seconds=1))
        ghost = "pt1.doesnotexist_" + run_suffix(ctx.run_id)[-6:] + "." + "A" * 43
        before = set(ctx.mongo.list_database_names())
        cases = {
            "no token": await c.get("/api/v1/probe/ping"),
            "malformed": await c.get("/api/v1/probe/ping", headers={h: "nope"}),
            "expired": await c.get("/api/v1/probe/ping", headers={h: expired}),
            "unknown database": await c.get("/api/v1/probe/ping", headers={h: ghost}),
            "fresh, wrong method": await c.post("/api/v1/probe/ping", headers={h: fresh}),
            "fresh": await c.get("/api/v1/probe/ping", headers={h: fresh}),
            "reused": await c.get("/api/v1/probe/ping", headers={h: fresh}),
        }
        created = set(ctx.mongo.list_database_names()) - before
    want = {k: 404 for k in cases} | {"fresh": 200}
    got = {k: r.status_code for k, r in cases.items()}
    assert got == want, f"token gate statuses {got}"
    assert not created, "a refused token created a database"
    assert all(r.json() == {"detail": "Not Found"} for k, r in cases.items() if k != "fresh"), "404 body differs"
    try:
        tokens.mint(db, tokens.MAX_TTL_S + 1)
    except ValueError:
        pass
    else:
        raise AssertionError("a token TTL above 300 s was accepted")
    return "404 for none/malformed/expired/unknown-db/reused/wrong-method; fresh works once; TTL capped at 300 s"


async def probe_facts_shape(ctx):
    routes.facts_limiter.__init__()
    async with asgi(probe_app()) as c:
        r = await c.get("/api/v1/probe/facts")
        others = [await c.request(m, "/api/v1/probe/facts") for m in ("POST", "PUT", "DELETE", "HEAD")]
        burst = [await c.get("/api/v1/probe/facts") for _ in range(10)]
    assert r.status_code == 200 and set(r.json()) == {"db_topology", "transactions"}, "facts shape"
    assert r.headers.get("cache-control") == "no-store", "facts must not be cached"
    assert r.json()["db_topology"] in ("standalone", "replica_set", "sharded")
    assert isinstance(r.json()["transactions"], bool)
    assert all(x.status_code == 404 for x in others), "non-GET methods must be 404"
    codes = [x.status_code for x in burst]
    assert codes.count(200) == 9 and codes[-1] == 404, f"limit 10/min per client not enforced: {codes}"
    ctx.extra["facts_route"] = r.json()
    return f"exactly two keys {r.json()}; no-store; non-GET 404; 11th request in a minute -> 404"


# ---------------------------------------------------------------- P1
async def probe_database(ctx):
    from .db_probes import run_db_probes  # noqa: PLC0415

    return await run_db_probes(ctx, probe_db(ctx).name)


# ---------------------------------------------------------------- P2
async def probe_outbox(ctx):
    from .outbox_proof import run_outbox_proof  # noqa: PLC0415

    return await run_outbox_proof(ctx, probe_db(ctx))


# ---------------------------------------------------------------- P3
async def probe_process_network(ctx):
    from .process_probe import run_process_network  # noqa: PLC0415

    return await run_process_network(ctx, probe_db(ctx))


# ---------------------------------------------------------------- P4
async def probe_storage(ctx):
    from .storage_probe import run_storage_probe  # noqa: PLC0415

    return await run_storage_probe(ctx)


# ---------------------------------------------------------------- P5
async def probe_platform_facts(ctx):
    from .platform_facts import run_platform_facts  # noqa: PLC0415

    return await run_platform_facts(ctx)


# ---------------------------------------------------------------- final
async def probe_cleanup(ctx):
    names = [d for d in ctx.mongo.list_database_names() if d.startswith(PROBE_DB_PREFIX)]
    mine = PROBE_DB_PREFIX + run_suffix(ctx.run_id)
    if mine in names:
        ctx.mongo.drop_database(probe_db_name(mine))
    left = [d for d in ctx.mongo.list_database_names() if d.startswith(PROBE_DB_PREFIX)]
    ctx.extra["probe_cleanup"] = {"probe_dbs_left": len(left), "own_db_was_created": mine in names}
    assert not left, f"{len(left)} tribe_probe_* database(s) left"
    return f"own probe database {'dropped' if mine in names else 'never created'}; 0 tribe_probe_* left"


def _checks():
    from core import Check  # noqa: PLC0415  harness core, importable when the harness runs

    return ([Check("probe.token_gate", probe_token_gate, WRITE),
             Check("probe.facts_shape", probe_facts_shape),
             Check("probe.database", probe_database, WRITE),
             Check("probe.outbox_d01", probe_outbox, WRITE),
             Check("probe.process_network", probe_process_network, WRITE),
             Check("probe.storage", probe_storage, WRITE),
             Check("probe.platform_facts", probe_platform_facts, WRITE)],
            [Check("probe.cleanup", probe_cleanup, WRITE)])


PROBE_CHECKS, PROBE_FINAL_CHECKS = _checks()
