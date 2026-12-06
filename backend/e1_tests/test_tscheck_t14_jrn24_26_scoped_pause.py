"""T14 JRN-24 + JRN-26: scoped pause hold/drain, @v2 leaves v1 running, whole-kind pause still works."""
import os
import subprocess
import sys
import time

import t14c
from t13 import CWD, PY


def ops(dbn, *a):
    r = subprocess.run([PY, "-m", "modules.platform_events.ops", *a, *t14c.OP, "--db", dbn], cwd=CWD,
                       capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-300:]
    return r.stdout


def status(dbn):
    import json
    r = subprocess.run([PY, "-m", "modules.platform_events.ops", "status", "--db", dbn], cwd=CWD,
                       capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-300:]
    return json.loads(r.stdout)


def test_hold_v2_drain_and_kind_pause():
    dbn = t14c.harness_name()
    d = t14c.mdb(dbn)
    try:
        # --- hold v1: relay keeps moving, 0 claims, 0 sends, replay dry run still plans
        ops(dbn, "pause", "--consumer", "security_notice@v1", "--policy", "hold")
        prov = t14c.Provider()

        async def held(md):
            accs = await t14c.lock_accounts(md, 3)
            moved = await t14c.relay_all(md)
            out = await t14c.consume(md, prov)
            return accs, moved, out
        accs, moved, out = t14c.run_harness(dbn, held)
        assert moved["moved"] >= 3 and d.events_outbox.count_documents({"entity_id": {"$in": accs}}) == 3, moved
        assert out == {"paused": 1} and prov.calls == 0 and d.events_receipts.count_documents({}) == 0, out
        missed = t14c.t14b.missed_rows(d, [t14c.t14b.acc_id()])
        rc, plan, err = t14c.ops_rc("replay", "--dry-run", "--from=-1d", *t14c.OP[:2], "--db", dbn)
        assert rc == 0 and plan.get("counts"), (plan, err)
        assert status(dbn)["scopes"]["security_notice@v1"]["state"] == "held"

        # --- resume v1, pause @v2 only: v1 keeps running
        ops(dbn, "resume", "--consumer", "security_notice@v1")
        ops(dbn, "pause", "--consumer", "security_notice@v2", "--policy", "hold")
        out = t14c.run_harness(dbn, lambda md: t14c.consume(md, prov))
        assert prov.calls == 3 and out.get("applied") == 3, out
        ops(dbn, "resume", "--consumer", "security_notice@v2")

        # --- drain: pause mid-pass; the claimed row finishes, nothing new taken; draining -> drained
        from modules.platform_events import ops as eops
        seen = {}
        prov2 = t14c.Provider()

        def on_claim():
            if seen:
                return
            eops.set_scope_paused(d, "security_notice@v1", True, "drain", "tscheck-sdet", "operator_test")
            ctrl = {c["_id"]: c for c in d.events_control.find({}, {"audit": 0})}
            seen["state"] = eops._scopes(d, ctrl)["security_notice@v1"]["state"]

        async def drain(md):
            await t14c.lock_accounts(md, 3)
            await t14c.relay_all(md)
            return await t14c.consume(md, prov2, hooks={"claimed": on_claim})
        out = t14c.run_harness(dbn, drain)
        assert seen["state"] == "draining", seen
        assert prov2.calls == 1 and out.get("applied") == 1 and out.get("paused") == 2, out
        st = status(dbn)["scopes"]["security_notice@v1"]
        assert st["state"] == "drained" and st["policy"] == "drain", st
        ops(dbn, "resume", "--consumer", "security_notice@v1")

        # --- whole-kind pause still works: real worker (flag on, fake provider) consumes nothing while paused
        ops(dbn, "pause", "--kind", "security_notice")
        assert status(dbn)["paused"]["security_notice"] is True
        code = ("import asyncio,sys; sys.path.insert(0,'.')\n"
                "from modules.platform_events import consumer, worker\n"
                "async def fake(*a): return None\n"
                "async def on(): return True\n"
                "consumer.PROVIDER['send'] = fake; consumer.PREVIEW_SENDS_PER_HOUR = 10**9; worker.workers_on = on\n"
                "try:\n asyncio.run(asyncio.wait_for(worker.run_forever(), 6))\n"
                "except (asyncio.TimeoutError, TimeoutError):\n pass\n")
        env = {k: v for k, v in os.environ.items() if k != "EVENTS_WORKER_POOL"}
        env.update(IDENTITY_DB_NAME=dbn)
        before = d.events_receipts.count_documents({})
        subprocess.run([sys.executable, "-c", code], cwd=CWD, env=env, capture_output=True, timeout=60)
        assert d.events_receipts.count_documents({}) == before, "kind pause: worker claimed work"
        ops(dbn, "resume", "--kind", "security_notice")
        print("JRN-24/26", {"drain_seen": seen, "drain_out": out, "missed": len(missed)})
    finally:
        t14c.drop(dbn)
