"""T10-A row 3 · JRN-5 / REQ-8..11, REQ-13, Q-3: pause, live writes, kill -9, resume vs an uninterrupted control.
Synthetic data only, in scratch DB tscheck_t10 (ledger + at most one synthetic collection at a time)."""
import json
import os
import signal
import sys
import time

sys.path.insert(0, "/app/backend/e1_tests")
import t10  # noqa: E402
from pymongo import MongoClient  # noqa: E402

from modules.platform_schema import ledger, runner  # noqa: E402
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call

N = 50_000
COLL = "tscheck_synth"


def _wait_offered(d, mid, n, proc, timeout=120):
    t0 = time.time()
    while time.time() - t0 < timeout:
        r = d.schema_migrations.find_one({"_id": mid}) or {}
        if r.get("counts", {}).get("offered", 0) >= n or proc.poll() is not None:
            return r
        time.sleep(0.005)
    raise AssertionError("worker too slow")


def _snap(d):
    return {x["_id"]: x for x in d[COLL].find({})}


def test_backfill_pause_live_writes_kill_resume_equals_control():
    t10.drop_scratch()
    d = t10.sync_db()
    try:
        # control: uninterrupted
        v0 = t10.seed(COLL, N)
        p = t10.worker("run", "ctrl", COLL)
        out, err = p.communicate(timeout=300)
        assert json.loads(out)["state"] == "completed", err[-300:]
        ctrl = _snap(d)
        ctrl_rec = d.schema_migrations.find_one({"_id": "tscheck.0001_ctrl"})
        assert ctrl_rec["counts"]["completed"] == v0 and ctrl_rec["counts"]["offered"] == N
        d[COLL].drop()

        # interrupted run
        t10.seed(COLL, N)
        mid = "tscheck.0001_intr"
        p = t10.worker("run", "intr", COLL)
        _wait_offered(d, mid, 10_000, p)
        assert shared_client()  # noqa
        d.schema_migrations.update_one({"_id": mid, "state": "running"}, {"$set": {"pause_requested": True}})
        out, err = p.communicate(timeout=120)
        r1 = d.schema_migrations.find_one({"_id": mid})
        assert r1["state"] == "paused" and r1["notes"]["paused_by"]["signal"] == "operator", (out, err[-300:])
        cp1 = r1["checkpoint"]
        assert 10_000 <= r1["counts"]["offered"] < N

        # live writes: old-writer lock on unprocessed docs, increments on processed docs
        unproc = [x["_id"] for x in d[COLL].find({"_id": {"$gt": cp1}, "schema_v": {"$exists": False}}, {"_id": 1}).limit(300)]
        proc_ = [x["_id"] for x in d[COLL].find({"_id": {"$lte": cp1}, "schema_v": 1}, {"_id": 1}).limit(300)]
        d[COLL].update_many({"_id": {"$in": unproc}}, {"$set": {"security_state": "LOCKED", "lock_reason": "live",
                                                                  "security_version": 9}})
        d[COLL].update_many({"_id": {"$in": proc_}}, {"$inc": {"security_version": 5}})

        # resume, then kill -9 midway
        p = t10.worker("resume", "intr", COLL)
        r_k = _wait_offered(d, mid, r1["counts"]["offered"] + 15_000, p)
        assert p.poll() is None, "worker finished before kill"
        os.kill(p.pid, signal.SIGKILL)
        p.wait()
        r2 = d.schema_migrations.find_one({"_id": mid})
        assert r2["state"] == "running" and r2["attempt"] == 2 and r2["checkpoint"] > cp1  # checkpoint survived kill
        cp2, stale_attempt = r2["checkpoint"], r2["attempt"]

        # more live writes after the kill, on unprocessed docs
        late = [x["_id"] for x in d[COLL].find({"_id": {"$gt": cp2}, "schema_v": {"$exists": False}}, {"_id": 1}).limit(100)]
        d[COLL].update_many({"_id": {"$in": late}}, {"$set": {"identities_version": 4}})

        p = t10.worker("resume", "intr", COLL)
        out, err = p.communicate(timeout=300)
        res = json.loads(out)
        assert res["state"] == "completed" and res["remaining"] == 0, err[-300:]
        r3 = d.schema_migrations.find_one({"_id": mid})
        assert r3["attempt"] == 3

        # a stale attempt cannot move the checkpoint or state
        async def stale(ad):
            ok = await ledger.advance(ad, mid, stale_attempt, checkpoint="acc_0000000")
            fin = await ledger.finish(ad, mid, stale_attempt, "failed")
            late_run = await runner._backfill(ad, t10.mig("intr", COLL), stale_attempt)
            return ok, fin, late_run
        ok, fin, late_run = t10.arun(stale)
        r4 = d.schema_migrations.find_one({"_id": mid})
        assert not ok and not fin and late_run["state"] == "stale"
        assert r4["checkpoint"] == r3["checkpoint"] and r4["state"] == "completed"

        # compare with control + live changes
        final = _snap(d)
        exp = {k: dict(v) for k, v in ctrl.items()}
        for i in unproc:
            exp[i].update(security_state="LOCKED", lock_reason="live", security_version=9)
        for i in proc_:
            exp[i]["security_version"] += 5
        for i in late:
            exp[i]["identities_version"] = 4
        diff = [k for k in exp if exp[k] != final.get(k)]
        missed = d[COLL].count_documents(runner.pending(t10.mig("x", COLL)))
        c = r3["counts"]
        evidence = {"docs": N, "v0": v0, "pause_cp": cp1, "kill_cp": cp2, "attempts": r3["attempt"], "counts": c,
                    "ctrl_counts": ctrl_rec["counts"], "missed": missed, "diff_vs_control+live": len(diff),
                    "live_unproc": len(unproc), "live_proc": len(proc_), "live_late": len(late),
                    "dead_attempt_unrecorded": v0 - c["completed"], "stale_advance": ok, "stale_run": late_run["state"]}
        print("BACKFILL", json.dumps(evidence, default=str))
        assert len(final) == N and missed == 0 and diff == []
        assert c["offered"] >= N and c["completed"] <= v0 and v0 - c["completed"] <= 200  # <= one window lost to kill
        assert all(final[i]["security_state"] == "LOCKED" for i in unproc)
    finally:
        t10.drop_scratch()


def test_real_identity_accounts_no_v0_and_locks_kept():
    d = shared_client()[os.environ["DB_NAME"]]
    locked_before = d.identity_accounts.count_documents({"security_state": "LOCKED"})
    import subprocess
    r = subprocess.run([t10.PY, "-m", "modules.platform_schema.cli", "run", "identity.0011_backfill_accounts_v1"],
                       cwd="/app/backend", capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stderr
    v0 = d.identity_accounts.count_documents({"$or": [{"schema_v": {"$exists": False}}, {"schema_v": {"$lt": 1}}]})
    total = d.identity_accounts.count_documents({})
    locked_after = d.identity_accounts.count_documents({"security_state": "LOCKED"})
    print("REAL", {"run_out": json.loads(r.stdout), "total": total, "v0": v0, "locked": (locked_before, locked_after)})
    assert locked_after == locked_before
    # Re-run of a completed backfill is skipped by `run` (completed is not claimable). Any v0 left must be explained:
    # written after the backfill completed, by the old T9-C1 binary in the mixed-version proof (t10mix accounts).
    done = d.schema_migrations.find_one({"_id": "identity.0011_backfill_accounts_v1"})["timings"]["completed_at"]
    left = list(d.identity_accounts.find({"$or": [{"schema_v": {"$exists": False}}, {"schema_v": {"$lt": 1}}]},
                                         {"created_at": 1, "email": 1}))
    unexplained = [x["_id"] for x in left if not (x["created_at"] > done and "t10mix" in (x.get("email") or ""))]
    print("V0_LEFT", len(left), "all old-binary t10mix created after backfill completed:", not unexplained)
    assert unexplained == []
