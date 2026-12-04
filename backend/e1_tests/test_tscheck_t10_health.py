"""T10-A row 4 · JRN-6 / REQ-12 + Q-2: probe-latency pause + operator resume; protected-path p95 during a backfill;
replication lag n/a on standalone. Synthetic backfill in scratch DB tscheck_t10; devhelp tscheck sessions."""
import json
import statistics
import sys
import time

import httpx

sys.path.insert(0, "/app/backend/e1_tests")
import devhelp  # noqa: E402
import t10  # noqa: E402

from modules.platform_schema import ledger, runner  # noqa: E402

COLL = "tscheck_synth"


def test_latency_budget_pauses_then_operator_resume_completes():
    t10.drop_scratch()
    try:
        v0 = t10.seed(COLL, 20_000)
        m = t10.mig("health", COLL)

        async def go(d):
            await ledger.sync(d, (m,))
            first = await runner.run_one(d, m, budget_ms=0.0001)  # lowered budget: trips after the first window
            rec = await ledger.get(d, m.id)
            again = await runner.run_one(d, m)  # run/startup never resumes a paused run
            done = await runner.resume(d, m)
            fin = await ledger.get(d, m.id)
            lag = await runner.replication_lag(d)
            return first, rec, again, done, fin, lag
        first, rec, again, done, fin, lag = t10.arun(go)
        print("HEALTH", json.dumps({"first": first, "paused_by": rec["notes"]["paused_by"], "again": again,
                                    "resume": done, "counts": fin["counts"], "health": fin["notes"].get("health"),
                                    "lag": lag}, default=str))
        assert first["state"] == "paused" and first["by"] == "probe_latency_ms"
        assert rec["notes"]["paused_by"]["signal"] == "probe_latency_ms" and rec["counts"]["offered"] == m.window
        assert again.get("skipped") == "not claimable"
        assert done["state"] == "completed" and done["remaining"] == 0 and fin["counts"]["completed"] == v0
        assert lag == "n/a (standalone)" and fin["notes"]["health"]["replication_lag"] == "n/a (standalone)"
    finally:
        t10.drop_scratch()


def _p95(c, url, h, n=200):
    ts = []
    for _ in range(n):
        t0 = time.perf_counter()
        r = c.get(url, headers=h)
        ts.append((time.perf_counter() - t0) * 1000)
        assert r.status_code == 200, (url, r.status_code, r.text[:120])
    return statistics.quantiles(ts, n=100)[94]


def test_protected_p95_during_backfill():
    acc, sess = devhelp.make_account("t10health", ["ios", "android", "web"])
    h = devhelp.auth(sess[0][1])
    me, dev = f"{devhelp.API}/auth/me", f"{devhelp.API}/auth/devices"
    t10.drop_scratch()
    d = t10.sync_db()
    try:
        t10.seed(COLL, 50_000)
        with httpx.Client(timeout=30) as c:
            b_me, b_dev = _p95(c, me, h), _p95(c, dev, h)
            p = t10.worker("loop", "lat", COLL, 100)
            while not d.schema_migrations.find_one({"state": "running"}):
                time.sleep(0.01)
            t0 = time.time()
            d_me, d_dev = _p95(c, me, h), _p95(c, dev, h)
            span = time.time() - t0
            d.tscheck_stop.insert_one({"_id": "stop"})
            out, err = p.communicate(timeout=120)
        loops = json.loads(out)
        ev = {"me_p95": [round(b_me, 2), round(d_me, 2)], "devices_p95": [round(b_dev, 2), round(d_dev, 2)],
              "during_s": round(span, 1), "backfill_loops": loops}
        print("P95", json.dumps(ev))
        assert loops["loops"] >= 1 and all(s == "completed" for s in loops["states"])
        assert d_me - b_me <= 50 and d_dev - b_dev <= 50
    finally:
        t10.drop_scratch()
