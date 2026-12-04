"""T15 batch C helpers: projection (P5) and contract versions (P6) on throwaway harness DBs."""
import json
import os
import subprocess

import t15b
from t15b import PY, CWD, T, harness_name, run_harness, drop, mdb, now, make, old_rows, Fake, cli, plan, inspect  # noqa: F401


def project_on(monkeypatch):
    from modules.platform_events import relay
    monkeypatch.setattr(relay, "OPTIONAL_ON", {"security_state"})


async def relay_and_project(d, holder="tscheck-t15c", passes=2):
    from modules.platform_events import consumer, relay, security_state
    for _ in range(passes):
        f = await relay.acquire(d, holder, 5)
        await relay.relay_once(d, f, limit=1000)
        await relay.release(d, holder, f)
        await consumer.consume_once(d, holder, limit=1000)
        await security_state.consume_once(d, holder, limit=1000)


def lock(dbn, acc):
    from modules.identity import security
    return run_harness(dbn, lambda d: security.lock(d, acc, "compromised", "tscheck-sdet"))


def unlock(dbn, acc):
    from modules.identity import security
    v = mdb(dbn).identity_accounts.find_one({"_id": acc})["security_version"]
    return run_harness(dbn, lambda d: security.unlock(d, acc, v, "tscheck-sdet"))


def rows(dbn):
    from modules.platform_contracts import projection
    return {r["_id"]: {k: v for k, v in r.items() if k != "updated_at"}
            for r in mdb(dbn)[projection.SECURITY_STATE].find({})}


def ops_json(dbn, *args):
    p = cli(dbn, *args)
    try:
        return p.returncode, json.loads(p.stdout), p.stderr[-400:]
    except ValueError:
        return p.returncode, {"raw": p.stdout[-400:]}, p.stderr[-400:]
