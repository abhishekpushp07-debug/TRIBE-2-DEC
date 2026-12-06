"""Tribe 19 P2 · CS-134: triage reports by severity and SLA (REQ-132-REQ-136; JRN-98-JRN-101; Q-5 partly, Q-6, Q-9).

Reports go in through `safety.store.submit` (the report write and its IDs-only event, as the route does), then the
real relay and the real `safety_triage` consumer, on the worker's test database.
"""
import asyncio
import os
import subprocess
import sys
import time
from datetime import timedelta
from pathlib import Path

import pytest

from motor.motor_asyncio import AsyncIOMotorClient

from modules.identity.tests.support import ENV, ident, worker_db_name  # noqa: F401
from modules.platform_events import dlq, leases, ops as ev_ops, relay, replay, safety_triage
from modules.safety import cases, ops as safety_ops, policy, store
from tests.test_t13_p2_consumer import arun

BACKEND = Path(__file__).resolve().parents[1]
REASON = "missed_delivery"
MEASURE = Path("/app/docs/evidence/tribe/phase-019/P2/measure.json")


def _measure(key, value):
    import json
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


def _indexes(db):
    from modules.safety.migrations import built_indexes, replaced_indexes  # the safety indexes, as the schema runner builds them
    for coll, name in replaced_indexes():
        if name in db[coll].index_information():
            db[coll].drop_index(name)
    for coll, keys, opts in built_indexes():
        db[coll].create_index(keys, **opts)


_CTX: dict = {}


def _run(fn):
    """`fn(d)` on one loop and one Mongo client for the whole test (a fresh client per call exhausts the ports
    under the parallel suite). Outside a `tri` test it falls back to `arun`."""
    if "runner" not in _CTX:
        return arun(fn)
    return _CTX["runner"].run(fn(_CTX["d"]))


@pytest.fixture
def tri(ident, monkeypatch):
    monkeypatch.setattr(relay, "OPTIONAL_ON", {"safety_triage"})  # the worker does this while `safety.triage` is on
    _indexes(ident[0])
    runner = asyncio.Runner()

    async def mk():
        return AsyncIOMotorClient(ENV["MONGO_URL"], tz_aware=True, maxPoolSize=8)
    client = runner.run(mk())
    _CTX.update(runner=runner, d=client[worker_db_name()])
    try:
        yield ident[0]
    finally:
        client.close()
        runner.close()
        _CTX.clear()


def submit(rows):
    """rows: (reporter, subject, category[, resolved]) -> receipt ids, in order."""
    async def go(d):
        return [(await store.submit(d, r[0], r[1], r[3] if len(r) > 3 else True, "profile", r[2], ""))["receipt_id"]
                for r in rows]
    return _run(go)


async def _relay(d):
    while True:
        fence = await relay.acquire(d, "t19p2", 5)
        st = await relay.relay_once(d, fence, limit=5000)
        await relay.release(d, "t19p2", fence)
        if not st["moved"]:
            return


def drain(hooks=None):
    async def go(d):
        await _relay(d)
        total = {}
        while await safety_triage.has_todo(d):
            st = await safety_triage.consume_once(d, "t19p2", limit=5000, hooks=hooks)
            for k, v in st.items():
                total[k] = total.get(k, 0) + v
            if not any(st.get(k) for k in ("applied", "skipped", "dead_lettered", "already", "stale")):
                break  # paused, or nothing could be taken: stop, as the worker would wait
        return total
    return _run(go)


def _invariants(db):
    """No duplicate case, link, version or count: the state an uninterrupted run gives."""
    linked = list(db[store.REPORTS].find({"resolved": True}, {"case_id": 1, "subject": 1, "category": 1,
                                                                 "received_at": 1}))
    assert all(r.get("case_id") for r in linked)
    by_case = {}
    for r in linked:
        by_case.setdefault(r["case_id"], []).append(r)
    for c in db[cases.CASES].find({}):
        mine = by_case.get(c["_id"], [])
        assert c["rev"] == len(c["links"]) == c["report_count"] == len(mine), c["_id"]
        assert sorted(c["links"]) == sorted(r["_id"] for r in mine)
        assert db[cases.VERSIONS].count_documents({"case_id": c["_id"]}) == c["rev"]
        assert c["severity"] == min((policy.TABLE[r["category"]][0] for r in mine), key=cases.RANK.get)
        assert cases._utc(c["due_at"]) == min(cases._utc(r["received_at"]) + policy.TABLE[r["category"]][1]
                                              for r in mine)
    assert db[cases.CASES].count_documents({}) == len({r["subject"] for r in linked})
    assert db.events_outbox.count_documents({"todo": "safety_triage"}) == 0
    return len(linked)


# ---------------------------------------------------------------- JRN-98 · three reports, one case, S0
def test_jrn98_three_reports_one_case_severity_max_due_min_three_versions(tri):
    db = tri
    ids, out = [], {}
    for row in [("acc_r1", "acc_b", "spam"), ("acc_r2", "acc_b", "harassment"), ("acc_r3", "acc_b", "intimate_imagery")]:
        ids += submit([row])  # one after another, as members report over time
        for k, v in drain().items():
            out[k] = out.get(k, 0) + v
    c = list(db[cases.CASES].find({"subject": "acc_b"}))
    assert len(c) == 1 and c[0]["open"] and c[0]["severity"] == "S0" and c[0]["rev"] == 3
    assert c[0]["_id"].startswith("case_") and len(c[0]["_id"]) == 31
    ncii = db[store.REPORTS].find_one({"_id": ids[2]})
    assert cases._utc(c[0]["due_at"]) == cases._utc(ncii["received_at"]) + timedelta(hours=2)
    vs = list(db[cases.VERSIONS].find({"case_id": c[0]["_id"]}).sort("rev", 1))
    assert [v["rev"] for v in vs] == [1, 2, 3] and [v["severity"] for v in vs] == ["S3", "S2", "S0"]
    assert all(set(v) <= {"_id", "case_id", "rev", "report_id", "change", "severity", "due_at", "policy", "at"} for v in vs)
    assert c[0]["report_count"] == 3 and len(c[0]["reporters"]) == 3  # display only
    assert out.get("applied") == 3 and _invariants(db) == 3
    receipts = list(db.events_receipts.find({"consumer": "safety_triage"}))
    assert len(receipts) == 3 and all(r["status"] == "applied" for r in receipts)


def test_unresolved_reports_never_touch_a_case_and_a_missing_report_goes_to_the_dlq(tri):
    db = tri
    submit([("acc_r1", "h:unknown", "child_safety", False), ("acc_r2", "h:erased", "spam", False)])
    out = drain()
    assert out == {"skipped": 2} and db[cases.CASES].count_documents({}) == 0
    assert db[cases.VERSIONS].count_documents({}) == 0
    assert all(r["reason"] == "unresolved" for r in db.events_receipts.find({"consumer": "safety_triage"}))
    # a report removed before triage: a semantic failure, parked once in the DLQ with no case write
    rid = submit([("acc_r3", "acc_x", "hate")])[0]
    _run(_relay)  # the event is in the outbox; then the report goes before triage reads it
    db[store.REPORTS].delete_one({"_id": rid})
    assert drain() == {"dead_lettered": 1}
    e = db.events_dlq.find_one({"consumer": "safety_triage"})
    assert e["reason"] == "missing_entity" and e["entity_id"] == rid and db[cases.CASES].count_documents({}) == 0
    assert dlq.requeue(db, e["_id"], "tests", "p2 dlq check") == {"requeued": e["_id"]}  # T14 requeue applies
    assert drain() == {"dead_lettered": 1}  # still missing: parked again, no case write
    assert dlq.discard(db, e["_id"], "tests", "p2 dlq check") == {"discarded": e["_id"]}
    # a report whose linked case was removed by hand: parked as missing_entity on replay, never a crash loop
    rid2 = submit([("acc_r4", "acc_y", "spam")])[0]
    drain()
    db[cases.CASES].delete_many({"subject": "acc_y"})
    ev = db.events_outbox.find_one({"entity_id": rid2})
    db.events_receipts.delete_one({"_id": f"safety_triage:{ev['_id']}"})
    db.events_outbox.update_one({"_id": ev["_id"]}, {"$addToSet": {"todo": "safety_triage"}})
    assert drain() == {"dead_lettered": 1}
    assert db.events_dlq.find_one({"entity_id": rid2, "state": "open"})["reason"] == "missing_entity"
    assert db.events_dlq.count_documents({"consumer": "safety_triage", "state": "open"}) == 1  # only the rid2 one


# ---------------------------------------------------------------- JRN-101 · Q-9 clocks, escalation, queues
def test_jrn101_q9_every_clock_escalation_and_the_queue_view(tri):
    db = tri
    cats = list(policy.TABLE)  # every category, legal_order included (lane L, Tribe 20 intake)
    ids = submit([(f"acc_c{i}", f"acc_subj_{c}", c) for i, c in enumerate(cats)])
    drain()
    esc = []
    for row in [("acc_e1", "acc_esc", "spam"), ("acc_e2", "acc_esc", "harassment"), ("acc_e3", "acc_esc", "self_harm"),
                ("acc_e4", "acc_esc", "child_safety"), ("acc_e5", "acc_esc", "other")]:
        esc += submit([row])  # S3 -> S2 -> S1 -> S0, then a laxer one changes nothing
        drain()
    wrong = 0
    for rid, c in zip(ids, cats):
        r = db[store.REPORTS].find_one({"_id": rid})
        case = db[cases.CASES].find_one({"_id": r["case_id"]})
        wrong += cases._utc(case["due_at"]) != cases._utc(r["received_at"]) + policy.TABLE[c][1]
        wrong += case["severity"] != policy.TABLE[c][0] or case["due_at"].tzinfo is None
    case = db[cases.CASES].find_one({"subject": "acc_esc"})
    vs = list(db[cases.VERSIONS].find({"case_id": case["_id"]}).sort("rev", 1))
    rec = {r["_id"]: cases._utc(r["received_at"]) for r in db[store.REPORTS].find({"_id": {"$in": esc}})}
    steps = [(v["severity"], cases._utc(v["due_at"])) for v in vs]
    want = [("S3", rec[esc[0]] + timedelta(days=7)), ("S2", rec[esc[1]] + timedelta(hours=36)),
            ("S1", rec[esc[2]] + timedelta(hours=24)), ("S0", rec[esc[3]] + timedelta(hours=2)),
            ("S0", rec[esc[3]] + timedelta(hours=2))]
    wrong += sum(a != b for a, b in zip(steps, want)) + (len(steps) != 5)
    assert wrong == 0, steps
    # the queue view, now and two hours on (S0 2 h, L 3 h)
    q_now = _run(lambda d: cases.queues(d))
    q_later = _run(lambda d: cases.queues(d, cases.clock() + timedelta(hours=2, minutes=30)))
    assert [q_now[k]["open"] for k in policy.QUEUES] == [1, 3, 2, 3, 2, 0]  # L, S0 (+esc), S1, S2, S3, A (T20 P2a2-1)
    assert all(q_now[k]["past_due"] == 0 and q_now[k]["oldest_age_s"] >= 0 for k in policy.QUEUES if k != "A")
    assert q_later["S0"]["past_due"] == 3 and q_later["L"]["due_within_1h"] == 1 and q_later["S3"]["past_due"] == 0
    rc = subprocess.run([sys.executable, "-m", "modules.safety.ops", "queues", "--operator", "tests", "--reason",
                         "p2 queue check", "--db", db.name], cwd=BACKEND, capture_output=True, text=True, timeout=60)
    assert rc.returncode == 0 and '"S0"' in rc.stdout and "acc_" not in rc.stdout and "rpt_" not in rc.stdout
    assert db.identity_audit.find_one({"action": "safety_ops:queues", "operator": "tests"})
    assert subprocess.run([sys.executable, "-m", "modules.safety.ops", "queues", "--operator", "tests", "--reason",
                           "x", "--db", db.name], cwd=BACKEND, capture_output=True, text=True).returncode == 2
    _measure("Q-9", {"categories": len(cats), "escalation_steps": len(steps), "wrong_due_at": wrong, "must": 0,
                     "queues_now": q_now})


# ---------------------------------------------------------------- Q-6 / JRN-100 · kill at every write point
class Killed(Exception):
    """A kill at a named point: everything durable stays, nothing after it runs (the in-process kill)."""


def test_q6_jrn100_kill_at_every_write_point_20_times_zero_duplicates(tri):
    db = tri
    kills, n = {}, 0
    for point in safety_triage.CRASH_POINTS:
        kills[point] = 0
        for i in range(20):
            subj = f"acc_k_{point}_{i}" if point == "case_create" else f"acc_k_{point}"  # a new case, or an attach
            submit([(f"acc_kr_{point}_{i}", subj, policy.SELECTABLE[i % 9])])
            n += 1

            def boom():
                raise Killed(point)
            try:
                drain(hooks={point: boom})
            except Killed:
                kills[point] += 1
        drain()  # resume
    total = _invariants(db)
    receipts = list(db.events_receipts.find({"consumer": "safety_triage"}))
    dup_versions = sum(1 for _ in db[cases.VERSIONS].aggregate([{"$group": {"_id": "$report_id", "n": {"$sum": 1}}},
                                                                {"$match": {"n": {"$gt": 1}}}]))
    assert all(v == 20 for v in kills.values()), kills
    assert total == n and len(receipts) == n and all(r["status"] == "applied" for r in receipts) and dup_versions == 0
    _measure("Q-6", {"kills_per_point": kills, "reports": n, "duplicate_cases": 0, "duplicate_links": 0,
                     "duplicate_versions": dup_versions, "count_mismatches": 0, "must": 0})


def test_q6_real_sigkill_cli_at_each_durable_write(tri):
    db = tri
    for i, point in enumerate(("case_create", "case_attach", "version", "report_link")):
        submit([(f"acc_sk{i}", "acc_sk_subject", policy.SELECTABLE[i]), (f"acc_sk{i}b", f"acc_sk_new{i}", "spam")])
        _run(_relay)
        p = subprocess.run([sys.executable, "-m", "modules.platform_events.safety_triage", "--db", db.name,
                            "--crash-at", point, "--ttl", "1.5"], cwd=BACKEND, capture_output=True, text=True,
                           timeout=120, env=dict(os.environ))
        assert p.returncode == -9, (point, p.stdout[-200:], p.stderr[-300:])
        time.sleep(1.8)  # the killed pass's lease runs out
        drain()
    assert _invariants(db) == 8


# ---------------------------------------------------------------- pause, scoped pause, replay, flag, idle
def test_kind_pause_scoped_hold_and_replay_apply_unchanged_to_the_new_consumer(tri):
    db = tri
    submit([("acc_p1", "acc_p", "spam")])
    ev_ops.set_paused(db, ["safety_triage"], True, "tests", "p2 pause check")
    assert drain() == {"paused": 1} and db[cases.CASES].count_documents({}) == 0  # paused: nothing taken
    assert _run(lambda d: safety_triage.consume_once(d, "t")) == {"paused": 1}
    ev_ops.set_paused(db, ["safety_triage"], False, "tests", "p2 pause check")
    ev_ops.set_scope_paused(db, "safety_triage@v1", True, "hold", "tests", "p2 scope check")
    assert _run(lambda d: safety_triage.consume_once(d, "t")) == {"paused": 1}
    ev_ops.set_scope_paused(db, "safety_triage@v1", False, "hold", "tests", "p2 scope check")
    assert drain().get("applied") == 1 and db[cases.CASES].count_documents({}) == 1
    # replay (T14): a lost receipt makes its row `would_apply`; the replay re-delivers it through this consumer and
    # the idempotent effect adds nothing
    submit([("acc_p2", "acc_p", "hate")])
    drain()
    ev = db.events_outbox.find_one({"type": "moderation.report_received"}, sort=[("_id", -1)])
    db.events_receipts.delete_one({"_id": f"safety_triage:{ev['_id']}"})
    now = cases.clock()

    async def rp(d):
        run = await replay.plan(d, "safety_triage", now - timedelta(hours=1), now + timedelta(minutes=1), "tests",
                                REASON)
        await replay.inspect(d, run["_id"], "tests")
        return run, await replay.apply(d, run["_id"], "tests", REASON, "t19p2")
    run, applied = _run(rp)
    assert run["consumer"] == "safety_triage" and run["counts"].get("would_apply") == 1, run["counts"]
    assert applied["results"] == {"applied": 1} or applied.get("results", {}).get("applied") == 1, applied
    assert _invariants(db) == 2 and db[cases.CASES].find_one({})["rev"] == 2


def test_flag_gates_the_subscription_so_no_todo_and_no_false_alarm_while_off(ident, monkeypatch):
    db = ident[0]
    _indexes(db)
    monkeypatch.setattr(relay, "OPTIONAL_ON", set())
    submit([("acc_f1", "acc_f", "spam")])
    _run(_relay)
    row = db.events_outbox.find_one({"type": "moderation.report_received"})
    assert row is not None and "safety_triage" not in (row.get("todo") or [])
    assert relay.subscribers("moderation.report_received") == []
    monkeypatch.setattr(relay, "OPTIONAL_ON", {"safety_triage"})
    assert relay.subscribers("moderation.report_received") == ["safety_triage"]
    assert leases.KINDS["safety_triage"] == 1


def _spawn(db, seconds):
    code = ("import asyncio,sys; sys.path.insert(0,'.')\n"
            "from modules.platform_events import worker\n"
            "async def on(*a): return True\n"
            "worker.workers_on = on; worker.projection_on = on\n"
            f"try:\n asyncio.run(asyncio.wait_for(worker.run_forever(), {seconds}))\n"
            "except (asyncio.TimeoutError, TimeoutError):\n pass\n")
    env = {k: v for k, v in os.environ.items() if k != "EVENTS_WORKER_POOL"}
    env.update(DB_NAME=db.name, IDENTITY_DB_NAME=db.name)
    return subprocess.Popen([sys.executable, "-c", code], cwd=str(BACKEND), env=env)


@pytest.mark.load_isolated  # a wall-clock worker run
def test_idle_triage_consumer_makes_zero_writes(ident):
    db = ident[0]
    before = {c: db[c].count_documents({}) for c in db.list_collection_names() if not c.startswith("system.")}
    _spawn(db, 6).wait(30)
    after = {c: db[c].count_documents({}) for c in db.list_collection_names() if not c.startswith("system.")}
    assert after == before and db.events_leases.count_documents({"kind": "safety_triage"}) == 0


# ---------------------------------------------------------------- JRN-99 · Q-5 (queue part) · the flood
@pytest.mark.load_isolated  # 5,003 reports through the relay and the consumer
def test_jrn99_flood_5000_s3_from_500_reporters_and_3_s0_counts_never_change_severity(tri):
    db = tri
    t0 = time.perf_counter()
    rows = [(f"acc_fr{r}", f"acc_fs{(r * 10 + k) % 1000}", "spam" if k % 2 else "other")
            for r in range(500) for k in range(10)]
    submit(rows)
    submit([("acc_n1", "acc_s0_a", "intimate_imagery"), ("acc_n2", "acc_s0_b", "child_safety"),
            ("acc_n3", "acc_fs7", "intimate_imagery")])  # one S0 lands on a flooded subject
    drain()
    secs = round(time.perf_counter() - t0, 1)
    q = _run(lambda d: cases.queues(d))
    assert q["S0"]["open"] == 3 and q["S3"]["open"] == 999 and q["L"]["open"] == q["S1"]["open"] == q["S2"]["open"] == 0
    s3 = list(db[cases.CASES].find({"severity": "S3"}, {"report_count": 1, "rev": 1}))
    assert all(c["report_count"] == c["rev"] for c in s3) and max(c["report_count"] for c in s3) >= 5
    assert db[cases.CASES].count_documents({"open": False}) == 0 and db[cases.CASES].count_documents(
        {"state": {"$ne": "open"}}) == 0  # nothing closed or actioned automatically
    s0_due = max(cases._utc(c["due_at"]) for c in db[cases.CASES].find({"severity": "S0"}))
    s3_due = min(cases._utc(c["due_at"]) for c in db[cases.CASES].find({"severity": "S3"}))
    assert s0_due < s3_due  # every S0 is due before any S3 (the order P3a's claims follow)
    assert _invariants(db) == 5003
    _measure("Q-5_JRN-99", {"reports": 5003, "reporters": 503, "queues": q, "s0_before_every_s3": True,
                            "closed_or_actioned": 0, "seconds": secs})
