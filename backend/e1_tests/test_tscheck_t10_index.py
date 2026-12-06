"""T10-B JRN-7/JRN-8 REQ-14..16 Q-7: the Devices index (preview ledger) + scratch explain + killOp cleanup."""
import json
import os
import subprocess
import time
from datetime import datetime, timedelta, timezone

from pymongo import MongoClient

import t10
from modules.identity.migrations import MIGRATIONS
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call

DB = "tscheck_t10b"
COLL = "tscheck_sessions"
REAL = next(m for m in MIGRATIONS if m.id == "identity.0012_index_sessions_devices_list")
WORKER = r'''
import json, sys, dataclasses
sys.path.insert(0, "/app/backend"); sys.path.insert(0, "/app/backend/e1_tests")
import t10
t10.SCRATCH = "tscheck_t10b"
from modules.platform_schema import ledger, runner
from modules.identity.migrations import MIGRATIONS
real = next(m for m in MIGRATIONS if m.id == "identity.0012_index_sessions_devices_list")
m = dataclasses.replace(real, id="tscheck.0001_devices_idx", collection="tscheck_sessions")
async def go(d):
    await ledger.sync(d, (m,))
    return await runner.run_one(d, m)
print(json.dumps(t10.arun(go), default=str))
'''


def cli():
    return shared_client(True)


def seed(n_total, hot=1000):
    d = cli()[DB]
    d[COLL].drop()
    d[COLL].create_index([("account_id", 1)])
    now = datetime.now(timezone.utc)
    docs = []
    for i in range(n_total):
        acc = "acc_hot" if i < hot else f"acc_{i % 20000:05d}"
        docs.append({"_id": f"ses_{i:08d}", "account_id": acc, "device": "web", "label": None,
                     "created_at": now, "last_used_at": now - timedelta(seconds=i),
                     "revoked_at": now if (i < hot and i % 2) else None})
        if len(docs) == 20000:
            d[COLL].insert_many(docs)
            docs = []
    if docs:
        d[COLL].insert_many(docs)


def devices_query(d):
    return [x["_id"] for x in d[COLL].find({"account_id": "acc_hot", "revoked_at": None,
                                            "last_used_at": {"$type": "date"}}).sort([("last_used_at", -1), ("_id", -1)]).limit(51)]


def worker():
    return subprocess.Popen([t10.PY, "-c", WORKER], cwd="/app/backend", stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, text=True)


def ledger_rec():
    return cli()[DB].schema_migrations.find_one({"_id": "tscheck.0001_devices_idx"})


def test_preview_devices_index_completed():
    d = cli()[os.environ["DB_NAME"]]
    rec = d.schema_migrations.find_one({"_id": REAL.id})
    assert rec and rec["state"] == "completed", rec and rec.get("state")
    n = rec["notes"]
    assert n.get("explain_before") and n.get("explain_after"), list(n)
    assert n["verified"]["listed"] and n["verified"]["index_serves_query"], n["verified"]
    assert "devices_list" in d.identity_sessions.index_information()
    print("preview", n["explain_before"]["examined_per_returned"], "->", n["explain_after"]["examined_per_returned"],
          n["explain_after"]["plan"])


def test_scratch_explain_and_killop_cleanup_then_rerun():
    try:
        # Q-7: 1,000 sessions for one account; before/after explain from the runner itself
        seed(100_000)
        d = cli()[DB]
        expected = devices_query(d)
        assert len(expected) == 51
        # JRN-8: kill the build mid-way
        p = worker()
        killed = None
        t0 = time.time()
        while time.time() - t0 < 30 and killed is None:
            for op in cli().admin.command({"currentOp": 1, "active": True, "ns": f"{DB}.{COLL}"}).get("inprog", []):
                if "createIndexes" in op.get("command", {}):
                    cli().admin.command({"killOp": 1, "op": op["opid"]})
                    killed = op["opid"]
                    break
            if p.poll() is not None:
                break
        out, err = p.communicate(timeout=120)
        res = json.loads(out.strip().splitlines()[-1]) if out.strip() else {"err": err[-400:]}
        rec = ledger_rec()
        print("kill", killed, res, rec["state"], rec["notes"].get("cleanup"), rec["notes"].get("error_code"))
        assert killed is not None, ("build finished before killOp", res)
        assert rec["state"] == "failed", rec["state"]
        assert rec["notes"]["cleanup"]["listed_after_cleanup"] is False
        assert "devices_list" not in d[COLL].index_information()
        assert all(not op.get("command", {}).get("createIndexes") for op in
                   cli().admin.command({"currentOp": 1, "ns": f"{DB}.{COLL}"}).get("inprog", []))
        assert devices_query(d) == expected  # old plan, same answer
        assert "devices_list" not in json.dumps(rec["notes"]["explain_after_failure"]["plan"])
        # rerun completes
        p = worker()
        out, err = p.communicate(timeout=180)
        res = json.loads(out.strip().splitlines()[-1])
        rec = ledger_rec()
        assert rec["state"] == "completed" and rec["attempt"] == 2, (rec["state"], rec["attempt"], err[-300:])
        b, a = rec["notes"]["explain_before"], rec["notes"]["explain_after"]
        print("Q-7 before", b["examined_per_returned"], b["plan"], "after", a["examined_per_returned"], a["plan"])
        assert a["examined_per_returned"] <= 2 and a["returned"] == 51
        assert b["examined_per_returned"] > a["examined_per_returned"]
        assert devices_query(d) == expected
    finally:
        cli().drop_database(DB)
