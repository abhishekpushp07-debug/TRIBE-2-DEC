"""Tribe 14 P3 · CS-168: scoped pause (`security_notice@v1`), hold and drain, late publish held and reconciled once,
rollback safety, the worker's bounded pool; JRN-24..JRN-28, Q-6 (and Q-1, Q-2, Q-3, Q-7, Q-8 re-checked).

Every pause here is on a per-test database (`ident`); the shared preview workers are never paused by this file.
"""
import json
import logging
import re
import subprocess
import types
import sys
import time
from pathlib import Path

import pytest
from starlette.testclient import TestClient

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.identity import security  # noqa: E402
from modules.identity.tests.support import H, app, ident  # noqa: E402,F401
from modules.integrations import client as integ_client  # noqa: E402
from modules.platform_events import consumer, dlq, leases, ops, relay, replay, restrictions, tasks, worker  # noqa: E402
from modules.platform_evidence.history import HISTORY_BASE
from tests.test_t13_p2_consumer import Fake, arun, make, move_and_consume  # noqa: E402
from tests.test_t14_p1_replay import NOW, _p95, _sign_in_calls, cli, inspect, missed, plan  # noqa: E402
from tests.test_t14_p2_dlq import pass_until_quiet, poison, spawn_worker  # noqa: E402

C, SCOPE = consumer.CONSUMER, consumer.SCOPE


@pytest.fixture(autouse=True)
def _fresh(monkeypatch):
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)  # the fake provider: no shared-sink budget
    integ_client.reset()
    yield
    integ_client.reset()


def pause(db, policy="hold", scope=SCOPE):
    return ops.set_scope_paused(db, scope, True, policy, "tests", "p3")


def resume(db, scope=SCOPE):
    return ops.set_scope_paused(db, scope, False, "hold", "tests", "p3")


def relay_pass(d):
    async def go(d):
        f = await relay.acquire(d, "t", 5)
        await relay.relay_once(d, f, limit=1000)
        await relay.release(d, "t", f)
    return go(d)


def lock_all(accs):
    for a in accs:
        arun(lambda d, a=a: security.lock(d, a, "compromised", "tests"))


# ---- JRN-24, REQ-27: hold on security_notice@v1: no new claims; the relay, replay and other scopes keep running


def test_jrn24_hold_stops_new_claims_for_that_scope_only(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    accs = make(db, 5)
    out = pause(db)
    try:
        assert out["epoch"] == 1 and out["policy"] == "hold"
        lock_all(accs)
        arun(relay_pass)  # the relay keeps running: events reach the outbox
        assert db.events_outbox.count_documents({"todo": C}) == 5
        stats = arun(lambda d: consumer.consume_once(d, "t", limit=1000))
        assert stats == {"paused": 1} and db.events_receipts.count_documents({}) == 0 and fake.sent == []
        for row in db.events_outbox.find({"todo": C}):  # and row by row (as replay applies): no claim either
            async def one(d, row=row):
                lease = await leases.grant(d, consumer.KIND, "t", 30)
                return await consumer.handle(d, row, lease)
            assert arun(one) == "paused"
        assert db.events_receipts.count_documents({}) == 0
        missed(db, accs[:2])  # replay keeps running: a dry run plans as usual
        assert plan()["counts"]["would_apply"] == 2
        st = json.loads(cli("status").stdout)
        assert st["scopes"][SCOPE]["state"] == "held" and st["paused"]["security_notice"] is False
        assert st["pending"]["outbox_open"][C] == 5
    finally:
        r = resume(db)
    assert r["paused"] is False
    pass_until_quiet(db)
    assert len(fake.sent) == 5
    # another version's scope is separate: pausing security_notice@v2 leaves this build (v1) running
    pause(db, scope="security_notice@v2")
    try:
        lock_all(accs[:1])
        arun(lambda d: move_and_consume(d, passes=1))
        assert len(fake.sent) == 6
    finally:
        resume(db, scope="security_notice@v2")


def test_scoped_pause_cli_refusals_and_whole_kind_pause_still_works(ident):
    db, _, _ = ident
    for bad in (["--consumer", "security_notice"], ["--consumer", "x@v1"], ["--consumer", SCOPE, "--policy", "x"]):
        assert cli("pause", *bad, "--operator", "tests", "--reason", "p3").returncode != 0
    assert cli("pause", "--consumer", SCOPE, "--operator", "a@b.example", "--reason", "p3").returncode != 0
    ok = cli("pause", "--consumer", SCOPE, "--policy", "drain", "--operator", "tests", "--reason", "p3")
    try:
        assert json.loads(ok.stdout)["scope"]["policy"] == "drain"
        st = json.loads(cli("status").stdout)
        assert st["scopes"][SCOPE]["state"] == "drained"
    finally:
        assert cli("resume", "--consumer", SCOPE, "--operator", "tests", "--reason", "p3").returncode == 0
    assert json.loads(cli("status").stdout)["scopes"][SCOPE]["state"] == "running"
    try:  # the T13 whole-kind pause is unchanged
        assert cli("pause", "--kind", "relay", "--operator", "tests", "--reason", "p3").returncode == 0
        assert json.loads(cli("status").stdout)["paused"]["relay"] is True
    finally:
        cli("resume", "--kind", "relay", "--operator", "tests", "--reason", "p3")
    audit = db.events_control.find_one({"_id": f"consumer:{SCOPE}"})["audit"]
    assert [a["paused"] for a in audit] == [True, False] and "@" not in json.dumps(audit, default=str)


# ---- JRN-25, REQ-28, REQ-29, Q-6: 100 forced pause races; 0 late publishes accepted; reconciled once on resume


def test_jrn25_q6_100_forced_pause_races_zero_late_publishes_reconciled_once(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    accs = make(db, 100)
    lock_all(accs)
    arun(relay_pass)
    rows = sorted(db.events_outbox.find({"todo": C}), key=lambda r: r["entity_id"])
    points = ["claimed", "sending", "sent"]
    tally = {"late_accepted": 0, "results": {}, "restricted": []}

    async def races(d):  # one client for all 100 races
        for i, row in enumerate(rows):
            point = points[i % 3]
            lease = await leases.grant(d, consumer.KIND, "t", 30)
            try:
                out = await consumer.handle(d, row, lease, hooks={point: lambda: pause(db)})
            finally:
                await leases.release(d, lease)
            tally["results"][out] = tally["results"].get(out, 0) + 1
            rec = await d.events_receipts.find_one({"event_id": row["_id"]})
            tally["late_accepted"] += rec["status"] in consumer.FINAL  # a publish after the pause, accepted
            if point == "claimed" and i % 2 == 0:  # restricted while held: never reissued
                restrictions.restrict(db, row["entity_id"], "privacy_request", "tests")
                tally["restricted"].append(row["_id"])
            ops.set_scope_paused(db, SCOPE, False, "hold", "tests", "p3", reconcile_now=False)
            await consumer.reconcile(d)  # the resume's reconciliation
    arun(races)
    late_accepted, results, restricted_during_pause = tally["late_accepted"], tally["results"], tally["restricted"]
    sends_before_reconcile = len(fake.sent)
    pass_until_quiet(db)
    per_receipt = {}
    for s in fake.sent:
        per_receipt[s["receipt"]] = per_receipt.get(s["receipt"], 0) + 1
    final = {r["event_id"]: r for r in db.events_receipts.find()}
    print("Q-6", {"races": 100, "points": {p: sum(1 for i in range(100) if points[i % 3] == p) for p in points},
                  "results": results, "late_publishes_accepted": late_accepted,
                  "sends_during_races": sends_before_reconcile, "sends_total": len(fake.sent),
                  "duplicates": sum(n - 1 for n in per_receipt.values()),
                  "restricted_reissued": sum(per_receipt.get(f"{C}:{e}", 0) for e in restricted_during_pause)})
    assert late_accepted == 0
    assert results == {"paused": 67, "held": 33}  # before any call: given back; after the call: held
    assert all(n == 1 for n in per_receipt.values())  # 0 duplicated
    for e in restricted_during_pause:  # 0 restricted reissued
        assert final[e]["reason"] == "restricted" and f"{C}:{e}" not in per_receipt
    assert all(final[r["_id"]]["status"] in ("applied", "skipped") for r in rows)  # 0 lost
    assert len(per_receipt) == 100 - len(restricted_during_pause)
    assert db.events_staged.count_documents({}) == 0 and db.events_outbox.count_documents({"todo": C}) == 0


def test_held_work_reconciles_once_and_a_second_resume_changes_nothing(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    [acc] = make(db, 1)
    lock_all([acc])
    arun(relay_pass)
    row = db.events_outbox.find_one({"todo": C})

    async def one(d):
        lease = await leases.grant(d, consumer.KIND, "t", 30)
        return await consumer.handle(d, row, lease, hooks={"sent": lambda: pause(db)})
    assert arun(one) == "held"
    held = db.events_staged.find_one({"kind": consumer.HELD_KIND})
    assert held and set(held["result"]) <= {"status", "reason", "updated_at", "sent_at"}
    first = resume(db)["reconciled"]
    second = resume(db)["reconciled"]
    assert first["reconciled"] == 1 and second == {"reconciled": 0, "superseded": 0, "released": 0}
    pass_until_quiet(db)
    assert len(fake.sent) == 1 and db.events_receipts.find_one()["status"] == "applied"


# ---- JRN-26, REQ-30: drain finishes claimed work, takes nothing new, shows drained


def test_jrn26_drain_finishes_claimed_work_takes_nothing_new_then_drained(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    accs = make(db, 4)
    lock_all(accs)
    arun(relay_pass)
    seen = {}

    def drain_now():
        pause(db, policy="drain")
        seen["during"] = ops._scopes(db, {c["_id"]: c for c in db.events_control.find()})[SCOPE]

    try:
        stats = arun(lambda d: consumer.consume_once(d, "t", limit=1000, hooks={"sending": drain_now}))
        assert seen["during"]["state"] == "draining" and seen["during"]["in_flight"] == 1
        assert stats.get("applied") == 1 and stats.get("paused") == 3 and len(fake.sent) == 1  # claimed work finished
        assert db.events_receipts.count_documents({}) == 1  # nothing new taken
        assert ops.status(db, True, "preview")["scopes"][SCOPE]["state"] == "drained"
    finally:
        resume(db)
    pass_until_quiet(db)
    assert len(fake.sent) == 4


# ---- JRN-27, REQ-31: a release rollback (an older build reading the state) reopens nothing


def _older_build(name, rev=HISTORY_BASE):  # D-105: T13-C1 (73cf6b2) is history only
    """The T13-C1 module source, loaded as a sibling module: an older build that knows nothing of restrictions,
    dead letters or scoped pauses."""
    src = subprocess.run(["git", "show", f"{rev}:backend/modules/platform_events/{name}.py"], cwd=BACKEND,
                         capture_output=True, text=True, check=True).stdout
    # T15-R2: built in memory, not written into backend/modules, so the dev server's file watcher (uvicorn --reload)
    # never restarts the preview backend in the middle of a suite run
    mod = types.ModuleType(f"modules.platform_events._rollback_{name}")
    mod.__package__ = "modules.platform_events"
    mod.__file__ = f"<git {rev}:backend/modules/platform_events/{name}.py>"
    exec(compile(src, mod.__file__, "exec"), mod.__dict__)  # noqa: S102 - our own source, from git
    return mod


def test_jrn27_rollback_keeps_restricted_restricted_and_discarded_never_rerun(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch, fail=[RuntimeError("email 429")] * 5)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)
    r_open, r_pending, dead, free = make(db, 4)
    lock_all([dead])
    arun(move_and_consume)
    pass_until_quiet(db)  # 5 failing calls: dead-lettered
    entry = db.events_dlq.find_one()["_id"]
    assert dlq.discard(db, entry, "tests", "p3") == {"discarded": entry}
    lock_all([r_open])
    arun(relay_pass)  # r_open: open in the outbox; r_pending: still pending on its owner
    lock_all([r_pending])
    for a in (r_open, r_pending):
        restrictions.restrict(db, a, "privacy_request", "tests")
    lock_all([free])
    old = _older_build("consumer")
    old_relay = _older_build("relay")
    monkeypatch.setitem(old.PROVIDER, "send", consumer.PROVIDER["send"])
    monkeypatch.setattr(old, "PREVIEW_SENDS_PER_HOUR", 10**9)
    sent_before = len(fake.sent)

    async def rollback(d):
        for _ in range(3):
            f = await old_relay.acquire(d, "old", 5)
            await old_relay.relay_once(d, f, limit=1000)
            await old_relay.release(d, "old", f)
            await old.consume_once(d, "old", limit=1000)
    arun(rollback)
    receipts = {r["entity_id"]: r for r in db.events_receipts.find()}
    email = {a["_id"]: a["email"] for a in db.identity_accounts.find({}, {"email": 1})}
    sent_to = [s["to"] for s in fake.sent[sent_before:]]
    assert sent_to == [email[free]]  # only the unrestricted, never-handled event
    assert receipts[r_open]["reason"] == receipts[r_pending]["reason"] == "restricted"
    assert receipts[dead]["reason"] == "discarded" and db.events_dlq.find_one({"_id": entry})["state"] == "discarded"
    assert db.events_restrictions.count_documents({}) == 2  # nothing in the rollback lowered or removed a watermark
    # and back on this build: still nothing reissued
    pass_until_quiet(db)
    assert [s["to"] for s in fake.sent[sent_before:]] == [email[free]]


# ---- JRN-28: privacy across every T14 store, the ops output and the logs

SCOPE_NAME = re.compile(r"\bsecurity_notice@v[0-9]+\b")
TIME = re.compile(r"\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[+-]\d{2}:\d{2}|Z)?")
PII = [re.compile(p) for p in (r"@", r"(?<![A-Za-z0-9])\d{6}(?![A-Za-z0-9])", r"\b\d{1,3}(?:\.\d{1,3}){3}\b",
                               r"eyJ[A-Za-z0-9_-]{8,}", r"(?i)bearer\s")]


def test_jrn28_no_email_name_code_token_or_ip_anywhere(ident, monkeypatch, caplog):
    db, _, _ = ident
    Fake(monkeypatch)
    accs = make(db, 3)
    with caplog.at_level(logging.INFO):
        lock_all(accs)
        arun(relay_pass)
        poison(db, accs[0], 1, type="identity.bogus")
        pass_until_quiet(db)
        restrictions.restrict(db, accs[1], "privacy_request", "tests")
        missed(db, accs[2:])
        run = plan()
        inspect(run["_id"])
        pause(db)
        resume(db)
        outs = [cli("status").stdout, cli("dlq", "list", "--operator", "tests", "--reason", "p3").stdout,
                cli("pause", "--consumer", SCOPE, "--operator", "tests", "--reason", "p3").stdout,
                cli("resume", "--consumer", SCOPE, "--operator", "tests", "--reason", "p3").stdout]
    emails = [a["email"] for a in db.identity_accounts.find({}, {"email": 1}) if a.get("email")]
    stores = {c: json.dumps(list(db[c].find()), default=lambda v: "<time>" if hasattr(v, "isoformat") else str(v))
              for c in (
        "events_dlq", "events_replay_runs", "events_restrictions", "events_control", "events_staged",
        "events_receipts", "events_outbox")}
    texts = {**stores, "ops": "\n".join(outs), "logs": caplog.text}
    texts = {k: TIME.sub("<time>", SCOPE_NAME.sub("<scope>", v)) for k, v in texts.items()}  # a scope; a time
    hits = {k: [p.pattern for p in PII if p.search(v)] for k, v in texts.items()}
    hits = {k: v for k, v in hits.items() if v}
    leaked = [k for k, v in texts.items() if any(e and e.split("@")[0] in v for e in emails)]
    print("JRN-28", {"scanned": sorted(texts), "hits": hits, "address_local_parts": leaked})
    assert hits == {} and leaked == []


# ---- the worker's bounded pool (D-50 condition): bounded, configurable, and sign-in unaffected


def test_worker_pool_is_bounded_and_configurable(monkeypatch):
    monkeypatch.delenv(worker.POOL_ENV, raising=False)
    assert worker.pool_plan() == (40, 12, 24)
    for raw, want in (("8", 8), ("1", 4), ("500", 48), ("x", 40)):
        monkeypatch.setenv(worker.POOL_ENV, raw)
        n, relay_n, consumer_n = worker.pool_plan()
        assert n == want and relay_n + consumer_n <= max(2, n - worker.POOL_HEADROOM) and min(relay_n, consumer_n) >= 1


@pytest.mark.load_isolated  # T15-R2: a timing measurement runs alone
def test_sign_in_p95_is_unaffected_while_the_worker_drains_at_its_default_pool(ident):
    db, sink, _ = ident
    accs = make(db, 6000)
    rows = [{"_id": f"evt_P3SIGNIN{i:018d}", "type": "identity.account_locked", "entity_id": a, "rev": 1,
             "at": NOW(), "todo": [C]} for i, a in enumerate(accs)]
    db.identity_accounts.update_many({"_id": {"$in": accs}}, {"$set": {"security_version": 1}})
    with TestClient(app(), headers=H) as tc:
        before = _sign_in_calls(tc, sink, "p3before")
        db.events_outbox.insert_many(rows)
        proc = spawn_worker(db, seconds=90)
        try:
            while db.events_receipts.count_documents({}) < 200:
                time.sleep(0.05)
            start = db.events_receipts.count_documents({"status": "applied"})
            during = _sign_in_calls(tc, sink, "p3during")
            drained_during = db.events_receipts.count_documents({"status": "applied"}) - start
        finally:
            proc.terminate()
            proc.wait(10)
    delta = _p95(during) - _p95(before)
    print("pool", {"default": worker.pool_plan(), "sign_in_calls": len(during), "p95_before_ms": round(_p95(before), 2),
                   "p95_during_ms": round(_p95(during), 2), "delta_ms": round(delta, 2),
                   "worker_applied_during": drained_during})
    assert 200 < drained_during < 6000 and delta <= 20  # draining all through; the Q-5 Must: +20 ms
