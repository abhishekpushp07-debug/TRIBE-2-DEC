"""T10-B T10-R1: rerun lifts only below-target docs (history kept), start-up catch-up, --budget-ms 0, preview v1."""
import json
import os
import subprocess

from pymongo import MongoClient

import t10
from modules.platform_schema import ledger, runner
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call

BF = "identity.0011_backfill_accounts_v1"


def v0_docs(n, tag):
    return [{"_id": f"acc_zz{tag}{i}", "email": f"tscheck-{tag}{i}@x.invalid", "policy_epoch": 1} for i in range(n)]


def test_rerun_lifts_only_below_target_and_keeps_history():
    try:
        t10.seed("tscheck_r1", 1000)
        m = t10.mig("r1", "tscheck_r1", window=200)

        async def first(d):
            await ledger.sync(d, (m,))
            return await runner.run_one(d, m)
        assert t10.arun(first)["state"] == "completed"
        sd = t10.sync_db()
        sd.tscheck_r1.insert_many(v0_docs(3, "a"))

        async def again(d):
            return await runner.rerun(d, m), await ledger.get(d, m.id)
        r1, rec1 = t10.arun(again)
        r2, rec2 = t10.arun(again)
        print("rerun1", r1, rec1["counts"], "rerun2", r2, rec2["counts"], [h["attempt"] for h in rec2["history"]])
        assert r1["state"] == "completed" and rec1["counts"]["completed"] == 3 and rec1["attempt"] == 2
        assert r2["state"] == "completed" and rec2["counts"]["completed"] == 0 and rec2["attempt"] == 3
        assert [h["attempt"] for h in rec2["history"]] == [1, 2] and rec2["history"][1]["counts"]["completed"] == 3
        assert sd.tscheck_r1.count_documents(runner.pending(m)) == 0
    finally:
        t10.drop_scratch()


def test_startup_catch_up_on_scratch():
    """runner.run (what startup.py calls with auto=True) on a scratch DB: completed backfill + 3 v0 docs -> catch-up."""
    src = open("/app/backend/modules/platform_schema/startup.py").read()
    assert "runner.run(" in src and "auto=True" in src, "startup does not call runner.run(auto=True)"
    try:
        sd = t10.sync_db()
        sd.identity_accounts.insert_many(v0_docs(3, "c"))
        sd.schema_migrations.insert_one({"_id": BF, "kind": "backfill", "owner": "identity", "collection": "identity_accounts",
                                         "state": "completed", "attempt": 1, "checkpoint": None,
                                         "counts": dict.fromkeys(ledger.COUNTS, 0), "timings": {}, "notes": {}})

        async def go(d):
            return await runner.run(d, only=BF, auto=True), await ledger.get(d, BF)
        out, rec = t10.arun(go)
        print("catch-up", out, rec["attempt"])
        assert out and out[0].get("catch_up") is True and out[0]["state"] == "completed"
        assert rec["attempt"] == 2 and sd.identity_accounts.count_documents({"schema_v": 1}) == 3
        out2, rec2 = t10.arun(go)
        assert out2 == [] and rec2["attempt"] == 2  # nothing below target -> untouched
    finally:
        t10.drop_scratch()


def test_cli_budget_ms_zero_honoured():
    try:
        sd = t10.sync_db()
        sd.identity_accounts.insert_many(v0_docs(1200, "b"))
        sd.schema_migrations.insert_one({"_id": BF, "kind": "backfill", "owner": "identity", "collection": "identity_accounts",
                                         "state": "completed", "attempt": 1, "checkpoint": None,
                                         "counts": dict.fromkeys(ledger.COUNTS, 0), "timings": {}, "notes": {}})
        env = {**os.environ, "DB_NAME": t10.SCRATCH}
        r = subprocess.run([t10.PY, "-m", "modules.platform_schema.cli", "rerun", BF, "--budget-ms", "0"], cwd="/app/backend",
                           env=env, capture_output=True, text=True, timeout=120)
        out = json.loads(r.stdout)
        rec = sd.schema_migrations.find_one({"_id": BF})
        print("budget0", out, rec["notes"].get("paused_by"))
        assert r.returncode == 0 and out["state"] == "paused" and out["by"] == "probe_latency_ms"
        assert rec["notes"]["paused_by"]["budget"] == 0.0
    finally:
        t10.drop_scratch()


def test_preview_accounts_all_v1():
    d = shared_client()[os.environ["DB_NAME"]]
    below = d.identity_accounts.count_documents({"$or": [{"schema_v": {"$exists": False}}, {"schema_v": {"$lt": 1}}]})
    rec = d.schema_migrations.find_one({"_id": BF})
    assert below == 0 and rec["state"] == "completed" and rec.get("history"), (below, rec["state"])
