"""T10-A row 2 · JRN-4 / REQ-6: the flags CLI refuses ON while a required migration is incomplete; never blocks
OFF, emergency-off, emergency-clear. Test flag + ledger in scratch DB tscheck_t10_flags; real flags unchanged."""
import json
import os
import subprocess
import sys

import pytest

sys.path.insert(0, "/app/backend/e1_tests")
import t10  # noqa: E402
from pymongo import MongoClient  # noqa: E402
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call

MID = "tscheck.9001_gate_probe"
REAL = [t10.PY, "-m", "modules.platform_flags.cli"]
WRAP = [t10.PY, "/app/backend/e1_tests/t10_flagcli.py"]
COMMON = ["--operator", "tscheck-t10", "--reason", "tscheck gate probe"]


def sh(cmd, *a):
    r = subprocess.run(cmd + list(a), cwd="/app/backend", capture_output=True, text=True, timeout=60)
    return r.returncode, r.stdout, r.stderr


def snapshot():
    d = shared_client()[os.environ["DB_NAME"]]
    rc, out, _ = sh(REAL, "list")
    assert rc == 0
    return {"list": json.loads(out), "audit_n": d.flags_audit.count_documents({}),
            "meta": d.flags_meta.find_one({"_id": "epoch"})}


@pytest.mark.preview_quiet  # T14-R1: the real flags' audit count must not move under another module's flag write
def test_flag_gate_on_refused_until_completed_off_never_blocked():
    cli_ = shared_client()
    s = cli_["tscheck_t10_flags"]
    cli_.drop_database("tscheck_t10_flags")
    before = snapshot()
    try:
        s.schema_migrations.insert_one({"_id": MID, "state": "running", "kind": "backfill", "owner": "tscheck"})
        on = ["set", "tscheck.gate_probe", "--scope", "environment", "--match", "preview", "--value", "on"] + COMMON
        rc, out, err = sh(WRAP, *on)
        print("ON_INCOMPLETE", rc, err.strip())
        assert rc == 2 and MID in err and "needs migrations completed" in err
        assert s.flags_rules.count_documents({"key": "tscheck.gate_probe", "value": True}) == 0
        rc, out, err = sh(WRAP, "set", "tscheck.gate_probe", "--scope", "campus", "--match", "tscheck.edu",
                          "--value", "on", "--expires-in", "1h", *COMMON)
        assert rc == 2 and MID in err
        off = ["set", "tscheck.gate_probe", "--scope", "environment", "--match", "preview", "--value", "off"] + COMMON
        rc, out, err = sh(WRAP, *off)
        assert rc == 0, err
        rc, out, err = sh(WRAP, "emergency-off", "--key", "tscheck.gate_probe", *COMMON)
        assert rc == 0, err
        rc, out, err = sh(WRAP, "emergency-clear", "--key", "tscheck.gate_probe", *COMMON)
        assert rc == 0, err
        s.schema_migrations.update_one({"_id": MID}, {"$set": {"state": "completed"}})
        rc, out, err = sh(WRAP, *on)
        assert rc == 0, err
        assert json.loads(out)["value"] is True
        print("ON_COMPLETED", out.replace("\n", "")[:160])
    finally:
        cli_.drop_database("tscheck_t10_flags")
    after = snapshot()
    print("REAL_FLAGS before/after", len(before["list"]["rules"]), before["audit_n"], before["meta"],
          "|", len(after["list"]["rules"]), after["audit_n"], after["meta"])
    assert before == after
