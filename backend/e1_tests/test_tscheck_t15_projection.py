"""JRN-43 + JRN-44: newest privacy wins in projection.apply; ops projection rebuild (dry run / swap);
kill -9 between CAS and receipt; idle consumer 0 writes; flag off in production."""
import os
import subprocess
import time
from datetime import timedelta

import pytest

import t13
import t15c


def test_apply_newer_only_and_restriction_is_sticky():
    from modules.platform_contracts import projection
    dbn = t15c.harness_name()
    e, w = "acc_tscheck_t15c_e", "acc_tscheck_t15c_w"
    try:
        async def go(d):
            p, n, out = projection.Proj.of(d), t15c.now(), []
            ap = lambda ent, rev, st, aud: projection.apply(p, ent, rev, st, aud, family="security")  # noqa: E731
            out.append(await ap(e, 2, {"at": n, "locked": True}, "ids_only"))
            out.append(await ap(e, 2, {"at": n, "locked": False}, "ids_only"))  # same rev: idempotent
            out.append(await ap(e, 1, {"at": n, "locked": False}, "ids_only"))  # older: stale
            out.append(await ap(e, 3, {"at": n}, "restricted"))
            out.append(await ap(e, 5, {"at": n, "locked": False}, "ids_only"))  # newer broad after restricted
            out.append(await ap(e, 4, {"at": n, "locked": False}, "ids_only"))  # older broad
            await d.events_restrictions.insert_one({"_id": w, "watermark": n})
            out.append(await ap(w, 7, {"at": n - timedelta(minutes=5), "locked": True}, "ids_only"))
            return out
        out = t15c.run_harness(dbn, go)
        assert out == ["applied", "stale", "stale", "restricted", "kept_restricted", "kept_restricted", "restricted"], out
        r = t15c.rows(dbn)
        assert r[e]["restricted"] is True and r[e]["locked"] is None and r[e]["rev"]["security"] == 5, r[e]
        assert r[w]["restricted"] is True and r[w]["locked"] is None, r[w]
    finally:
        t15c.drop(dbn)


def test_rebuild_dry_run_then_swap_equals_live_and_stays_restricted(monkeypatch):
    from modules.platform_contracts import projection
    from modules.platform_events import restrictions
    t15c.Fake(monkeypatch)
    t15c.project_on(monkeypatch)
    dbn = t15c.harness_name()
    try:
        d = t15c.mdb(dbn)
        a, b, c = t15c.make(d, 3)
        for x in (a, b, c):
            t15c.lock(dbn, x)
        t15c.run_harness(dbn, t15c.relay_and_project)
        restrictions.restrict(d, c, "privacy_request", "tscheck-sdet")
        t15c.unlock(dbn, c)  # newer, broad: must not widen
        t15c.run_harness(dbn, t15c.relay_and_project)
        live = t15c.rows(dbn)
        assert live[c]["restricted"] is True and live[c]["locked"] is None, live[c]
        assert live[a]["locked"] is True and live[a]["restricted"] is False, live[a]
        d[projection.SECURITY_STATE].update_one({"_id": a}, {"$set": {"locked": False}})  # drift
        base = ["projection", "rebuild", "--name", "security_state", "--operator", "tscheck-sdet", "--reason",
                "tscheck"]
        rc, out, err = t15c.ops_json(dbn, *base, "--dry-run")
        assert rc == 0, err
        rb = out["rebuild"]
        assert rb["dry_run"] is True and rb["swapped"] is False and rb["diff"]["different"] >= 1, rb
        assert d[projection.SECURITY_STATE].find_one({"_id": a})["locked"] is False  # not swapped
        rc, out, err = t15c.ops_json(dbn, *base)
        assert rc == 0 and out["rebuild"]["swapped"] is True, (out, err)
        assert t15c.rows(dbn) == live  # rebuilt == live application
        assert t15c.rows(dbn)[c]["restricted"] is True
        rc, out, _ = t15c.ops_json(dbn, *base, "--dry-run")
        assert out["rebuild"]["diff"]["equal"] is True, out
        assert d[projection.AUDIT].count_documents({"operator": "tscheck-sdet"}) == 3
        rc2, _, err2 = t15c.ops_json(dbn, "projection", "rebuild", "--name", "security_state", "--operator",
                                     "x@y.z", "--reason", "r", "--dry-run")
        assert rc2 != 0 and "refused" in err2
    finally:
        t15c.drop(dbn)


def test_kill9_between_cas_and_receipt_then_resume_zero_divergent(monkeypatch):
    from modules.platform_events import security_state
    t15c.Fake(monkeypatch)
    t15c.project_on(monkeypatch)
    dbn = t15c.harness_name()
    try:
        d = t15c.mdb(dbn)
        accs = t15c.make(d, 20)
        for x in accs:
            t15c.lock(dbn, x)

        async def relay_only(dd):
            from modules.platform_events import relay
            f = await relay.acquire(dd, "tscheck-t15c", 5)
            await relay.relay_once(dd, f, limit=1000)
            await relay.release(dd, "tscheck-t15c", f)
        t15c.run_harness(dbn, relay_only)
        kills = 0
        for n in (5, 4):
            p = subprocess.run([t15c.PY, "-m", "modules.platform_events.security_state", "--db", dbn, "--crash-at",
                                "effect", "--crash-after", str(n), "--ttl", "1.0"], cwd=t15c.CWD,
                               capture_output=True, text=True, timeout=120)
            kills += p.returncode == -9
            time.sleep(1.3)
        t15c.run_harness(dbn, lambda dd: security_state.consume_once(dd, "tscheck-resume", limit=1000))
        rec = list(d.events_receipts.find({"consumer": "security_state"}))
        assert kills == 2 and len(rec) == 20 and all(r["status"] == "applied" for r in rec), (kills, len(rec))
        r = t15c.rows(dbn)
        divergent = [x for x in accs if r.get(x, {}).get("locked") is not True or r[x]["rev"]["security"] != 2]
        assert divergent == [], divergent[:3]
        rc, out, err = t15c.ops_json(dbn, "projection", "rebuild", "--name", "security_state", "--operator",
                                     "tscheck-sdet", "--reason", "tscheck", "--dry-run")
        assert rc == 0 and out["rebuild"]["diff"]["equal"] is True, (out, err)
    finally:
        t15c.drop(dbn)


@pytest.mark.load_isolated
def test_idle_security_state_consumer_makes_zero_writes():
    dbn = t15c.harness_name()
    try:
        d = t15c.mdb(dbn)
        t15c.make(d, 2)
        code = ("import asyncio,sys; sys.path.insert(0,'.')\n"
                "from modules.platform_events import consumer, worker\n"
                "async def fake(*a): return None\n"
                "async def on(): return True\n"
                "consumer.PROVIDER['send'] = fake; consumer.environment = lambda: 'staging'\n"
                "worker.workers_on = on; worker.projection_on = on\n"
                "try:\n asyncio.run(asyncio.wait_for(worker.run_forever(), 6))\n"
                "except (asyncio.TimeoutError, TimeoutError):\n pass\n")
        env = {k: v for k, v in os.environ.items() if k != "EVENTS_WORKER_POOL"}
        env.update(DB_NAME=dbn, IDENTITY_DB_NAME=dbn)
        before = t13.ns_writes(dbn)
        p = subprocess.run([t15c.PY, "-c", code], cwd=t15c.CWD, env=env, capture_output=True, text=True, timeout=60)
        assert p.returncode == 0, p.stderr[-300:]
        after = t13.ns_writes(dbn)
        changed = {k: after[k] - before.get(k, 0) for k in after if after[k] != before.get(k, 0)}
        assert changed == {}, changed
    finally:
        t15c.drop(dbn)


def test_projection_flag_off_in_production():
    from datetime import datetime, timezone
    from modules.platform_flags import store
    from modules.platform_flags.evaluate import Context, evaluate
    from modules.platform_flags.registry import BY_KEY, MIN_APP_VERSION

    async def go(_d):
        snap = await store.snapshot()
        ctx = lambda env: Context(environment=env, campus=None, app_version=MIN_APP_VERSION, account=None)  # noqa
        now = datetime.now(timezone.utc)
        return evaluate("platform.contracts_projection", ctx("production"), snap, now), \
            evaluate("platform.contracts_projection", ctx("preview"), snap, now)
    prod, prev = t15c.run_harness(t15c.harness_name(), go)
    assert "platform.contracts_projection" in BY_KEY
    assert prod is False and prev is True, (prod, prev)
