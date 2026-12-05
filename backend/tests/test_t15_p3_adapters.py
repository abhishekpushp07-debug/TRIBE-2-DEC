"""Tribe 15 P3 · CS-219: compatibility adapters for out-of-date event versions.

REQ-43..REQ-45; JRN-37..JRN-39; Q-5, Q-8, Q-9 (Q-9 by the P1 test).
"""
import pytest  # noqa: E402  T17-R2: the load_isolated marker
import json
import statistics
import sys
import time
from pathlib import Path

import bson
from bson import json_util

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.identity import security  # noqa: E402
from modules.identity.tests.support import ident  # noqa: E402,F401
from modules.platform_contracts import adapters, exports, gate, registry  # noqa: E402
from modules.platform_contracts.adapters import Adapter  # noqa: E402
from modules.platform_events import consumer, dlq, replay, restrictions  # noqa: E402
from tests.test_t13_p2_consumer import Fake, arun, make, move_and_consume  # noqa: E402
from tests.test_t14_p1_replay import cli, inspect, missed, plan  # noqa: E402
from tests.test_t14_p2_dlq import pass_until_quiet  # noqa: E402

FIXTURES = json_util.loads((BACKEND / "tests" / "fixtures" / "adapters" / "identity_v0.json").read_text())["cases"]
T = "identity.account_locked"


def old_rows(db, accs, v=0, todo=True):
    """Outbox rows as a pre-registry build wrote them: `v` 0, `seq` instead of `rev`, a free-text `origin`."""
    ids = missed(db, accs, v=v, todo=todo)
    db.events_outbox.update_many({"_id": {"$in": ids}}, {"$rename": {"rev": "seq"},
                                                        "$set": {"origin": "lock by support"}})
    return ids


# ---- REQ-43, Q-5: the fixed fixtures, byte for byte; 0 broadened


def test_q5_fixtures_adapt_byte_for_byte_and_are_never_broader_than_restricted():
    assert len(FIXTURES) == 100
    broadened, mismatches = 0, 0
    for case in FIXTURES:
        got, cls, diag = adapters.adapt(case["input"])
        again = adapters.adapt(json_util.loads(json_util.dumps(case["input"])))[0]
        assert diag is None and registry.validate(got) == []
        mismatches += bson.encode(got) != bson.encode(case["expected"]) or bson.encode(again) != bson.encode(got)
        broadened += cls != case["expected_data_class"]
        assert "origin" not in got  # free text never carried into ids_only
    print("Q-5", {"fixtures": 100, "byte_mismatches": mismatches, "broadened": broadened,
                  "with_class_no_scope": sum("data_class" in c["input"] for c in FIXTURES),
                  "with_scope_no_class": sum("scope" in c["input"] for c in FIXTURES)})
    assert mismatches == 0 and broadened == 0


def test_gate_fails_on_a_missing_or_invalid_or_nondeterministic_adapter():
    assert gate.adapter_findings() == []
    no_step = {k: v for k, v in adapters.ADAPTERS.items() if k != (T, 0)}
    bad = {**adapters.ADAPTERS, (T, 0): Adapter(T, 0, 1, lambda ev: {"event_id": ev["event_id"], "type": T, "v": 1},
                                                adapters.ADAPTERS[(T, 0)].sample)}
    n = {"i": 0}

    def drifting(ev):
        n["i"] += 1
        return {**adapters._identity_v0_to_v1(ev), "rev": ev["seq"] + n["i"] % 2}
    flaky = {**adapters.ADAPTERS, (T, 0): Adapter(T, 0, 1, drifting, adapters.ADAPTERS[(T, 0)].sample)}
    codes = {name: {f["code"] for f in gate.adapter_findings(adapters=a)}
             for name, a in (("missing", no_step), ("invalid", bad), ("nondeterministic", flaky))}
    assert codes == {"missing": {"adapter_missing"}, "invalid": {"adapter_invalid_output"},
                     "nondeterministic": {"adapter_nondeterministic"}}
    assert gate.findings() == []  # and the real gate (inside `contract check`) is clean


# ---- JRN-37, REQ-44: old events, live and through the relay; restricted class; no export disclosure


def test_jrn37_old_events_adapt_live_are_restricted_and_never_exported(ident, monkeypatch, tmp_path):
    db, _, _ = ident
    monkeypatch.setenv(exports.EXPORT_DIR_ENV, str(tmp_path))
    fake = Fake(monkeypatch)
    a, b, c = make(db, 3)
    old_rows(db, [a])  # already in the outbox, written by an older build
    arun(lambda d: security.lock(d, b, "compromised", "tests"))
    db.identity_accounts.update_one({"_id": b}, [{"$set": {"pending_events": {"$map": {  # still pending: v0 shape
        "input": "$pending_events", "in": {"v": 0, "event_id": "$$this.event_id", "type": "$$this.type",
                                           "entity_id": "$$this.entity_id", "seq": "$$this.rev",
                                           "at": "$$this.at", "origin": "self-service"}}}}}])
    arun(lambda d: security.lock(d, c, "compromised", "tests"))  # a current event, for comparison
    arun(move_and_consume)
    moved = db.events_outbox.find_one({"entity_id": b})
    assert moved["v"] == 1 and moved["rev"] >= 1 and moved["adapted_from"] == 0 and moved["data_class"] == "restricted"
    assert "seq" not in moved and "origin" not in moved
    recs = {r["entity_id"]: r for r in db.events_receipts.find()}
    assert {recs[x]["status"] for x in (a, b, c)} == {"applied"} and len(fake.sent) == 3  # policy: owner notices
    assert recs[a]["data_class"] == recs[b]["data_class"] == "restricted" and "data_class" not in recs[c]
    m = exports.run(db, "receipt_outcomes", "tests", "p3")
    assert m["rows"] == 1 and m["excluded"]["class"] == 2  # restricted receipts never leave in an export


# ---- JRN-38, REQ-45: no adapter: held as schema_refused, diagnosed, everywhere; restriction comes first


def test_jrn38_no_adapter_is_held_with_a_diagnosis_live_in_replay_and_in_dlq_show(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    x, y, z = make(db, 3)
    old_rows(db, [x, y], v=7)  # from a newer build (after a rollback): no adapter path to v1
    restrictions.restrict(db, y, "privacy_request", "tests")
    missed(db, [z], v=7)  # not in anyone's todo: only a replay would reach it
    run = plan()
    assert run["counts"]["schema_refused"] == 1  # the missed one
    arun(move_and_consume)
    rx, ry = (db.events_receipts.find_one({"entity_id": e}) for e in (x, y))
    assert (rx["reason"], rx["diagnosis"]) == ("schema_refused", f"no_adapter:{T}:v7->v1")
    assert ry["reason"] == "restricted"  # T14 precedence: restriction before schema
    entry = db.events_dlq.find_one({"entity_id": x})
    show = json.loads(cli("dlq", "show", entry["_id"], "--operator", "tests", "--reason", "p3").stdout)
    text = json.dumps(show)
    assert "no_adapter:identity.account_locked:v7->v1" in text and "lock by support" not in text and "@" not in text
    assert dlq.requeue(db, entry["_id"], "tests", "p3") == {"refused": "no_adapter"}
    assert fake.sent == []
    inspect(run["_id"])
    r = cli("replay", "--apply", run["_id"], "--operator", "tests", "--reason", "operator_test")
    assert r.returncode == 0 and db[replay.RUNS].find_one({"_id": run["_id"]})["state"] == "applied"


# ---- JRN-39: kill -9 after the effect, before the checkpoint, replaying old events; resume; 0 extra sends


def test_jrn39_kill9_during_a_replay_of_old_events_resumes_with_zero_extra_sends(ident, tmp_path):
    db, _, _ = ident
    accs = make(db, 200)
    old_rows(db, accs, todo=False)
    run = plan()
    assert run["counts"]["would_apply"] == 200
    inspect(run["_id"])
    sends = tmp_path / "sends.jsonl"
    base = ["replay", "--apply", run["_id"], "--operator", "tests", "--reason", "operator_test",
            "--fake-provider", str(sends), "--lease-ttl", "0.5"]
    for n in (23, 61, 40):
        assert cli(*base, "--crash-at", "effect", "--crash-after", str(n)).returncode == -9
        time.sleep(0.6)
    assert cli(*base).returncode == 0
    per = {}
    for line in sends.read_text().splitlines():
        rid = json.loads(line)["receipt"]
        per[rid] = per.get(rid, 0) + 1
    done = db[replay.RUNS].find_one({"_id": run["_id"]})
    print("JRN-39", {"old_events": 200, "kills": 3, "sends": sum(per.values()), "extra_sends":
                     sum(v - 1 for v in per.values()), "results": done["results"]})
    assert sum(per.values()) == 200 and max(per.values()) == 1 and done["state"] == "applied"
    assert db.events_receipts.count_documents({"data_class": "restricted", "status": "applied"}) == 200


# ---- Q-8: adapter + validation per event


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_q8_adapter_plus_validation_per_event():
    evs = [c["input"] for c in FIXTURES] * 10
    times = []
    for ev in evs:
        t0 = time.perf_counter()
        got, _, _ = adapters.adapt(ev)
        assert registry.validate(got) == []
        times.append((time.perf_counter() - t0) * 1000)
    times.sort()
    p95 = times[int(0.95 * (len(times) - 1))]
    print("Q-8", {"events": len(evs), "p50_ms": round(statistics.median(times), 4), "p95_ms": round(p95, 4)})
    assert p95 < 2
