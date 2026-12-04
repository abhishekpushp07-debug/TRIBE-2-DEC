"""JRN-36: a restriction set during an export excludes that entity's remaining rows."""
import csv
import os
import tempfile

import t15a


def test_restriction_mid_export(monkeypatch):
    from modules.platform_contracts import exports
    from modules.platform_events.restrictions import restrict
    dbn = t15a.harness_name()
    tmp = tempfile.mkdtemp(prefix="tscheck-t15-exp-")
    monkeypatch.setenv("OPS_EXPORT_DIR", tmp)
    try:
        d = t15a.mdb(dbn)
        a, b = t15a.ent_id(), t15a.ent_id()
        for i in range(6):  # sorted by _id: a, b, a, b, a, b
            d.events_dlq.insert_one({"_id": f"tscheck-t15-r{i}", "consumer": "security_notice", "event_id": "evt_x",
                                     "entity_id": a if i % 2 == 0 else b, "type": "identity.account_locked",
                                     "reason": "x", "attempts": 1, "state": "open", "at": t15a.now()})
        hit = {}

        def on_row(n):
            if n == 1 and not hit:
                hit["x"] = restrict(d, a, "operator_test", "tscheck-sdet")
        m = exports.run(d, "dlq_summary", "tscheck-sdet", "tscheck mid", on_row=on_row)
        ents = [r[3] for r in list(csv.reader(open(os.path.join(tmp, m["file"]), newline="")))[1:]]
        assert ents.count(a) == 1 and ents.count(b) == 3, ents
        assert m["excluded"]["restricted"] == 2
        assert d.contracts_export_manifests.find_one({"_id": m["_id"]})["excluded"]["restricted"] == 2
        m2 = exports.run(d, "dlq_summary", "tscheck-sdet", "tscheck after")
        ents2 = [r[3] for r in list(csv.reader(open(os.path.join(tmp, m2["file"]), newline="")))[1:]]
        assert a not in ents2 and m2["excluded"]["restricted"] == 3
    finally:
        t15a.drop(dbn)
