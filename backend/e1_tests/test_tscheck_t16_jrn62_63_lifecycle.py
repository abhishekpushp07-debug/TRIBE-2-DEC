"""JRN-62 retention disposal and JRN-63 legal holds, on the fake store (in-process, isolated test DB)."""
import json
import subprocess
import sys
from datetime import timedelta

from t16b import _close_clients, ident, rd, stor, bulk, run, signed_in, jpeg, grant, uploaded, KB  # noqa: F401
from modules.platform_storage import reconcile
from tests.test_t16_p3_reconcile import arun
from tests.test_t16_p6_lifecycle import make, revoke_ago, restrict_ago, served, NOW


def cli(db, *a):
    return subprocess.run([sys.executable, "-m", "modules.platform_storage.ops", *a, "--db", db.name],
                          cwd="/app/backend", capture_output=True, text=True, timeout=60)


def test_retention_disposes_due_keeps_others_idle_writes_nothing(rd):
    db, sink, fake = rd
    rev, _ = make(rd, 2, "tscheck-t16c-r1@example.com", "9.8.7.1")
    wm, owner_b = make(rd, 1, "tscheck-t16c-r2@example.com", "9.8.7.2")
    keep, _ = make(rd, 2, "tscheck-t16c-r3@example.com", "9.8.7.3")
    revoke_ago(db, rev, 31)
    revoke_ago(db, keep[:1], 29)
    restrict_ago(db, owner_b, wm, 8)
    stats = arun(reconcile.run_pass)["disposition"]
    assert stats["disposed"] == 3
    for i in rev + wm:
        a = db.storage_assets.find_one({"_id": i})
        assert a["state"] == "disposed" and a.get("disposed_at") and a.get("disposed_reason")
        assert "wrapped_key" not in a["pinned"] and "nonce" not in a["pinned"]
        c = db.storage_cases.find_one({"_id": f"disposed:{i}"}) or db[reconcile.CASES].find_one({"_id": f"disposed:{i}"})
        assert c and c["state"] != "pending"
    assert [db.storage_assets.find_one({"_id": i})["state"] for i in keep] == ["revoked", "ready"]
    assert served(rd, rev[:1], "tscheck-t16c-r1@example.com") == [404]
    before = db.storage_assets.count_documents({"state": "disposed"})
    assert arun(reconcile.run_pass)["disposition"]["disposed"] == 0
    assert db.storage_assets.count_documents({"state": "disposed"}) == before


def test_hold_blocks_once_then_release_disposes_and_ops_output_clean(rd):
    db, sink, fake = rd
    ids, owner = make(rd, 1, "tscheck-t16c-h1@example.com", "9.8.7.4")
    revoke_ago(db, ids, 40)
    assert cli(db, "hold", "--scope", "asset", "--target", ids[0], "--operator", "a@b.c", "--reason", "x").returncode
    r = cli(db, "hold", "--scope", "asset", "--target", ids[0], "--operator", "tscheck", "--reason", "tscheck_lit",
            "--until", (NOW + timedelta(days=1)).isoformat())
    assert r.returncode == 0, r.stderr[-300:]
    hid = json.loads(r.stdout)["hold"]
    s1 = arun(reconcile.run_pass)["disposition"]
    assert s1["blocked_by_hold"] == 1 and db.storage_assets.find_one({"_id": ids[0]})["state"] != "disposed"
    assert db.storage_cases.count_documents({"_id": f"hold_blocks_disposal:{ids[0]}", "state": "open"}) == 1
    assert arun(reconcile.run_pass)["disposition"]["blocked_by_hold"] == 0
    for o in (cli(db, "assets").stdout, cli(db, "holds").stdout, cli(db, "cases").stdout):
        assert "@" not in o and "tribe/" not in o and "wrapped" not in o and "bytes" not in o
    assert json.loads(cli(db, "release", "--id", hid, "--operator", "tscheck", "--reason", "done").stdout)["released"]
    assert arun(reconcile.run_pass)["disposition"]["disposed"] == 1
    assert db.storage_cases.find_one({"_id": f"hold_blocks_disposal:{ids[0]}"})["state"] != "open"
    assert db.storage_audit.count_documents({"kind": {"$in": ["hold_placed", "hold_released"]}}) == 2
