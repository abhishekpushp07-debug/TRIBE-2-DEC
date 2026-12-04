"""JRN-34 + JRN-35: operator export and CSV safety (CLI, harness DB, temp export dir)."""
import csv
import hashlib
import io
import os
import tempfile

import t15a

HOSTILE = ["=1+1", "+cmd", "-2", "@SUM(A1)", "\tx", "\rx", "\uff1d1", "\uff0b1", "\uff0d1", "\uff20x", "\u22121",
           " =x"]


def _seed(d):
    for i, h in enumerate(HOSTILE):
        d.events_dlq.insert_one({"_id": f"tscheck-t15-{i:02d}", "consumer": "security_notice", "event_id": "evt_x",
                                 "entity_id": t15a.ent_id(), "type": "identity.account_locked", "reason": h,
                                 "attempts": 1, "state": "open", "at": t15a.now()})
    d.events_dlq.insert_one({"_id": "tscheck-t15-unreg", "consumer": "x", "entity_id": t15a.ent_id(),
                             "type": "tscheck.unregistered", "reason": "r", "state": "open", "at": t15a.now()})


def test_export_csv_manifest_and_refusals():
    dbn = t15a.harness_name()
    tmp = tempfile.mkdtemp(prefix="tscheck-t15-exp-")
    env = {"OPS_EXPORT_DIR": tmp}
    try:
        d = t15a.mdb(dbn)
        _seed(d)
        rc, out, err = t15a.ops_rc("export", "dlq_summary", "--operator", "tscheck-sdet", "--reason",
                                   "tscheck audit", "--db", dbn, env=env)
        assert rc == 0, err
        m = out["export"]
        raw = open(os.path.join(tmp, m["file"]), "rb").read()
        assert not raw.startswith(b"\xef\xbb\xbf") and b"\r\n" in raw
        assert hashlib.sha256(raw).hexdigest() == m["sha256"]
        rows = list(csv.reader(io.StringIO(raw.decode("utf-8"), newline="")))
        assert rows[0][0] == "entry_id"
        assert len(rows) - 1 == m["rows"] == len(HOSTILE)
        assert m["classes"] == ["ids_only"] and m["excluded"]["class"] == 1
        reasons = [r[5] for r in rows[1:]]
        for h in HOSTILE:
            assert ("'" + h) in reasons, repr(h)  # neutralised, and round-trips literally
        dm = d.contracts_export_manifests.find_one({"_id": m["_id"]})
        assert dm["rows"] == m["rows"] and dm["sha256"] == m["sha256"]
        assert "=1+1" not in str(dm) and "tscheck-t15-00" not in str(dm)  # no row contents
        for args in (["--operator", "", "--reason", "r"], ["--operator", "op", "--reason", " "],
                     ["--operator", "a@b", "--reason", "r"], ["--operator", "op", "--reason", "x@y"],
                     ["--operator", "op", "--reason", "r", "--out", "/tmp/tscheck-outside.csv"],
                     ["--operator", "op", "--reason", "r", "--out", "../escape.csv"]):
            rc, _, err = t15a.ops_rc("export", "receipt_outcomes", *args, "--db", dbn, env=env)
            assert rc != 0 and "refused" in err, (args, err)
        rc, _, err = t15a.ops_rc("export", "receipt_outcomes", "--reason", "r", "--db", dbn, env=env)
        assert rc != 0
        assert not os.path.exists("/tmp/tscheck-outside.csv")
        rc, out, err = t15a.ops_rc("export", "receipt_outcomes", "--operator", "tscheck-sdet", "--reason", "r",
                                   "--db", dbn, env=env)
        assert rc == 0 and out["export"]["rows"] == 0, err
    finally:
        t15a.drop(dbn)
