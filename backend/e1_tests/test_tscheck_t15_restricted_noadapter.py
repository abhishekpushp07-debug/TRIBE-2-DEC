"""JRN-38 + JRN-39: old events are restricted and never exported; no adapter -> schema_refused everywhere;
kill -9 between effect and checkpoint during a v0 replay resumes with 0 extra sends."""
import json
import os
import tempfile
import time

import t15b


def test_old_event_restricted_and_not_exported(monkeypatch):
    from modules.platform_contracts import exports
    dbn = t15b.harness_name()
    monkeypatch.setenv(exports.EXPORT_DIR_ENV, tempfile.mkdtemp(prefix="tscheck-t15b-"))
    fake = t15b.Fake(monkeypatch)
    try:
        d = t15b.mdb(dbn)
        [a] = t15b.make(d, 1)
        [eid] = t15b.old_rows(d, [a])
        t15b.run_harness(dbn, t15b.move_and_consume)
        row = d.events_outbox.find_one({"_id": eid})
        r = d.events_receipts.find_one({"entity_id": a})
        assert r and r["status"] == "applied" and r["data_class"] == "restricted", r
        assert len(fake.sent) == 1
        m = exports.run(d, "receipt_outcomes", "tscheck-sdet", "tscheck t15b")
        assert m["rows"] == 0 and m["excluded"]["class"] >= 1, m
        assert row is not None
    finally:
        t15b.drop(dbn)


def test_no_adapter_schema_refused_receipt_dlq_show_and_dry_run(monkeypatch):
    fake = t15b.Fake(monkeypatch)
    dbn = t15b.harness_name()
    diag = f"no_adapter:{t15b.T}:v7->v1"
    try:
        d = t15b.mdb(dbn)
        x, z = t15b.make(d, 2)
        t15b.old_rows(d, [x], v=7)
        t15b.old_rows(d, [z], v=7, todo=False)  # only a replay reaches it
        run = t15b.plan(dbn)
        assert run["counts"].get("schema_refused") == 1, run["counts"]
        t15b.run_harness(dbn, t15b.move_and_consume)
        r = d.events_receipts.find_one({"entity_id": x})
        assert r["reason"] == "schema_refused" and r["diagnosis"] == diag, r
        e = d.events_dlq.find_one({"entity_id": x})
        p = t15b.cli(dbn, "dlq", "show", e["_id"], "--operator", "tscheck-sdet", "--reason", "tscheck")
        assert p.returncode == 0, p.stderr[-300:]
        assert diag in p.stdout and "lock by support" not in p.stdout and "@" not in p.stdout
        assert fake.sent == []
    finally:
        t15b.drop(dbn)


def test_relay_dlq_for_pending_v7_event():
    from modules.platform_events import relay
    from modules.platform_events.producer import event_id
    dbn = t15b.harness_name()
    try:
        d = t15b.mdb(dbn)
        [a] = t15b.make(d, 1)
        eid = event_id()
        d.identity_accounts.update_one({"_id": a}, {"$set": {"relay_fence": 0}, "$push": {"pending_events": {
            "v": 7, "event_id": eid, "type": t15b.T, "entity_id": a, "seq": 2, "at": t15b.now(), "origin": "x y"}}})

        async def go(dd):
            f = await relay.acquire(dd, "tscheck-relay", 5)
            return await relay.relay_once(dd, f)
        stats = t15b.run_harness(dbn, go)
        dl = d.events_dlq.find_one({"_id": f"relay:{eid}"})
        assert dl is not None, (stats, list(d.events_dlq.find({}, {"_id": 1, "reason": 1})))
        assert "no_adapter" in json.dumps(dl, default=str) and "x y" not in json.dumps(dl, default=str), dl
    finally:
        t15b.drop(dbn)


def test_kill9_replay_v0_zero_extra_sends():
    dbn = t15b.harness_name()
    try:
        d = t15b.mdb(dbn)
        accs = t15b.make(d, 40)
        t15b.old_rows(d, accs, todo=False)
        run = t15b.plan(dbn)
        assert run["counts"]["would_apply"] == 40, run["counts"]
        t15b.inspect(dbn, run["_id"])
        sends = os.path.join(tempfile.mkdtemp(prefix="tscheck-t15b-"), "sends.jsonl")
        base = ["replay", "--apply", run["_id"], "--operator", "tscheck-sdet", "--reason", "operator_test",
                "--fake-provider", sends, "--lease-ttl", "0.5"]
        for n in (7, 13):
            p = t15b.cli(dbn, *base, "--crash-at", "effect", "--crash-after", str(n))
            assert p.returncode == -9, (p.returncode, p.stderr[-300:])
            time.sleep(0.6)
        p = t15b.cli(dbn, *base)
        assert p.returncode == 0, p.stderr[-300:]
        per = {}
        for line in open(sends).read().splitlines():
            k = json.loads(line)["receipt"]
            per[k] = per.get(k, 0) + 1
        assert sum(per.values()) == 40 and max(per.values()) == 1, (sum(per.values()), max(per.values()))
        assert d.events_receipts.count_documents({"data_class": "restricted", "status": "applied"}) == 40
    finally:
        t15b.drop(dbn)
