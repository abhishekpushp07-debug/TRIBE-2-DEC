"""Tribe 14 P1 · CS-166: limited replay (dry run to an isolated view, inspect, apply with checkpoints), restrictions.

REQ-14..REQ-20; JRN-11..JRN-17; Q-1 (dry run, apply, normal consume, resume), Q-2, Q-5, Q-7, Q-8.
"""
import asyncio
import json
import os
import re
import signal
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from starlette.testclient import TestClient

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.identity import accounts, security  # noqa: E402
from modules.identity.tests.support import H, app, code_from, ident, worker_db_name  # noqa: E402,F401
from modules.platform_events import consumer, leases, ops, replay, restrictions, worker  # noqa: E402
from modules.platform_events.producer import event_id  # noqa: E402
from tests.test_t13_p2_consumer import Fake, arun, make, move_and_consume  # noqa: E402

C = consumer.CONSUMER
NOW = lambda: datetime.now(timezone.utc)  # noqa: E731


def missed(db, accs, v=None, todo=False, at=None):
    """Outbox rows the live consumer never handled (no todo): what a replay is for. The account holds the rev."""
    rows = []
    for a in accs:
        row = {"_id": event_id(), "type": "identity.account_locked", "entity_id": a, "rev": 1,
               "at": at or NOW() - timedelta(hours=2), "source": "identity_accounts", "moved_at": NOW(), "fence": 1}
        if v is not None:
            row["v"] = v
        if todo:
            row["todo"] = [C]
        rows.append(row)
    db.identity_accounts.update_many({"_id": {"$in": accs}}, {"$set": {"security_version": 1}})
    db.events_outbox.insert_many(rows)
    return [r["_id"] for r in rows]


def plan(frm="-1d", to="now", **kw):
    async def go(d):
        return await replay.plan(d, C, ops._when(frm), ops._when(to), "tests", "operator_test", **kw)
    return arun(go)


def inspect(run_id):
    return arun(lambda d: replay.inspect(d, run_id, "tests"))


def apply(run_id, hooks=None, rate=10_000):
    return arun(lambda d: replay.apply(d, run_id, "tests", "operator_test", "t", hooks=hooks, rate=rate))


def refused(fn):
    with pytest.raises(replay.Refused) as e:
        fn()
    return e.value.code


def writes_except_runs(db):
    return {c: list(db[c].find()) for c in ("events_outbox", "events_receipts", "events_staged", "identity_accounts")}


# ---- JRN-11, REQ-14, REQ-18, REQ-20: the dry run plans every row and has no effect


def test_jrn11_dry_run_plans_each_outcome_into_the_isolated_view_with_zero_effects(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    a = make(db, 23)
    missed(db, a[:5])
    done = missed(db, a[5:10])
    db.events_receipts.insert_many([{"_id": f"{C}:{e}", "consumer": C, "event_id": e, "status": "applied"}
                                    for e in done])
    missed(db, a[10:15])
    for x in a[10:15]:
        restrictions.restrict(db, x, "operator_test", "tests")
    missed(db, a[15:20], v=2)
    missed(db, a[20:], todo=True)
    before = writes_except_runs(db)
    run = plan()
    assert run["counts"] == {"would_apply": 5, "already_applied": 5, "restricted": 5, "schema_refused": 5}
    assert run["left_to_live"] == 3 and run["state"] == "dry_run"
    assert writes_except_runs(db) == before and fake.sent == []  # 0 effects outside the isolated view
    assert db[replay.RUNS].count_documents({}) == 1
    view = inspect(run["_id"])
    assert len(view["rows_by_plan"]["would_apply"]) == 5 and db[replay.RUNS].find_one()["state"] == "inspected"


# ---- JRN-12, REQ-15: the bound


def test_jrn12_wider_than_the_bound_is_refused_with_a_reason_and_no_run(ident):
    db, _, _ = ident
    assert refused(lambda: plan("-8d")) == "window_too_wide"
    db.events_outbox.insert_many([{"_id": event_id(), "type": "identity.account_locked", "entity_id": "acc_X",
                                   "rev": i, "at": NOW() - timedelta(minutes=5)} for i in range(10_001)])
    assert refused(lambda: plan("-1d")) == "too_many_events"
    assert refused(lambda: plan("now", "-1d")) == "bad_window"
    assert refused(lambda: arun(lambda d: replay.plan(d, "nobody", NOW() - timedelta(hours=1), NOW(), "tests",
                                                       "operator_test"))) == "unknown_consumer"
    assert db[replay.RUNS].count_documents({}) == 0


# ---- JRN-13, REQ-16, REQ-20: apply only from an inspected, unexpired run; only would_apply rows


def test_jrn13_apply_needs_inspection_and_no_expiry_and_applies_only_would_apply(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)
    a = make(db, 8)
    missed(db, a[:4])
    done = missed(db, a[4:])
    db.events_receipts.insert_many([{"_id": f"{C}:{e}", "consumer": C, "event_id": e, "status": "applied"}
                                    for e in done])
    run = plan()
    assert refused(lambda: apply(run["_id"])) == "run_not_inspected"
    old = plan()
    db[replay.RUNS].update_one({"_id": old["_id"]}, {"$set": {"expires_at": NOW() - timedelta(seconds=1)}})
    assert refused(lambda: inspect(old["_id"])) == "run_expired"
    db[replay.RUNS].update_one({"_id": old["_id"]}, {"$set": {"state": "inspected"}})
    assert refused(lambda: apply(old["_id"])) == "run_expired"
    assert refused(lambda: apply("rpl_missing")) == "run_not_found"
    inspect(run["_id"])
    out = apply(run["_id"])
    assert out["state"] == "applied" and out["results"] == {"applied": 4, "already_applied": 4}
    assert len(fake.sent) == 4  # already_applied rows sent nothing
    assert refused(lambda: apply(run["_id"])) == "run_done"


# ---- Q-1, JRN-14, REQ-17: 200 restricted events, never reissued (dry run, apply, normal consume, resume)


def test_q1_jrn14_200_restricted_events_are_never_reissued_on_any_path(ident, monkeypatch, tmp_path):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)
    a = make(db, 220)
    replayed, live, resumed = a[:100], a[100:200], a[200:]
    missed(db, replayed)
    early = plan()  # planned before the restriction: the race (a historic event replayed after a tombstone)
    assert early["counts"]["would_apply"] == 100
    inspect(early["_id"])
    for x in replayed + live:
        restrictions.restrict(db, x, "privacy_request", "tests")
    dry = plan()
    assert dry["counts"]["restricted"] == 100  # path 1: dry run lists them as restricted
    out = apply(early["_id"])  # path 2: apply re-checks every row at the moment of the effect
    assert out["results"] == {"skipped": 100} and fake.sent == []
    missed(db, live, todo=True, at=NOW() - timedelta(minutes=30))
    db.identity_accounts.update_many({"_id": {"$in": live}}, {"$set": {"security_version": 1}})
    arun(move_and_consume)  # path 3: normal consume
    # path 4: resume. 20 more rows: apply crashes after 5 effects, then all 20 are restricted, then it resumes
    db.events_outbox.delete_many({"entity_id": {"$in": replayed}})
    missed(db, resumed)
    run = plan()
    inspect(run["_id"])
    sends = tmp_path / "sends.jsonl"
    rc = cli("replay", "--apply", run["_id"], "--operator", "tests", "--reason", "operator_test", "--fake-provider",
             str(sends), "--crash-at", "effect", "--crash-after", "5", "--lease-ttl", "0.5").returncode
    time.sleep(0.6)
    for x in resumed:
        restrictions.restrict(db, x, "privacy_request", "tests")
    cli("replay", "--apply", run["_id"], "--operator", "tests", "--reason", "operator_test", "--fake-provider",
        str(sends), "--lease-ttl", "0.5")
    sent_before_restriction = len(sends.read_text().splitlines())
    restricted = [r for r in db.events_receipts.find({"entity_id": {"$in": replayed + live}})]
    assert rc == -9 and sent_before_restriction == 5 and fake.sent == []
    assert len(restricted) == 200 and {(r["status"], r["reason"]) for r in restricted} == {("skipped", "restricted")}
    assert db.events_receipts.count_documents({"entity_id": {"$in": resumed}, "reason": "restricted"}) == 15
    print("Q-1", {"restricted_events": 200 + 15, "paths": ["dry_run", "apply", "normal_consume", "resume"],
                  "reissued": 0})


# ---- Q-2, JRN-15: 500-event replay, 5 kill -9 after the effect and before the checkpoint, 0 extra sends


def cli(*args, db=None):
    return subprocess.run([sys.executable, "-m", "modules.platform_events.ops", *args, "--db", db or worker_db_name()],
                          cwd=BACKEND, capture_output=True, text=True, timeout=180)


def test_q2_jrn15_500_event_replay_5_kills_after_effect_resumes_with_zero_extra_sends(ident, tmp_path):
    db, _, _ = ident
    a = make(db, 500)
    missed(db, a)
    run = plan()
    inspect(run["_id"])
    sends = tmp_path / "sends.jsonl"
    base = ["replay", "--apply", run["_id"], "--operator", "tests", "--reason", "operator_test",
            "--fake-provider", str(sends), "--lease-ttl", "0.5"]
    kills, checkpoints = [37, 90, 41, 120, 55], []
    for n in kills:
        r = cli(*base, "--crash-at", "effect", "--crash-after", str(n))
        assert r.returncode == -9, r.stdout[-300:] + r.stderr[-600:]
        checkpoints.append(db[replay.RUNS].find_one({"_id": run["_id"]})["checkpoint"])
        time.sleep(0.6)  # the dead replay's lease runs out
    last = cli(*base)
    assert last.returncode == 0, last.stdout[-300:] + last.stderr[-600:]
    per = {}
    for line in sends.read_text().splitlines():
        rid = json.loads(line)["receipt"]
        per[rid] = per.get(rid, 0) + 1
    done = db[replay.RUNS].find_one({"_id": run["_id"]})
    assert checkpoints == [36, 125, 165, 284, 338]  # each crash leaves the checkpoint one row behind the effect
    assert sum(per.values()) == 500 and max(per.values()) == 1  # 0 extra sends
    assert done["state"] == "applied" and done["checkpoint"] == 500
    assert done["results"] == {"applied": 495, "already": 5}  # the 5 re-handled rows met their final receipt
    print("Q-2", {"events": 500, "kills": 5, "checkpoints_at_kill": checkpoints, "sends": sum(per.values()),
                  "extra_sends": 0, "results": done["results"]})


# ---- JRN-16, REQ-18 on the live path


def test_jrn16_unsupported_schema_is_refused_live_and_in_replay(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    [x, y] = make(db, 2)
    missed(db, [x], v=2, todo=True)
    missed(db, [y], v=2)
    arun(move_and_consume)
    r = db.events_receipts.find_one({"entity_id": x})
    assert (r["status"], r["reason"]) == ("skipped", "schema_refused") and fake.sent == []
    assert plan()["counts"]["schema_refused"] == 2  # both rows: the schema check comes before the receipt check


# ---- Q-5, Q-8, JRN-17, REQ-19: a 10,000-event replay does not slow sign-in or live delivery


def _p95(xs):
    xs = sorted(xs)
    return xs[int(0.95 * (len(xs) - 1))]


def _sign_in_calls(tc, sink, tag, n=100):
    ms = []
    for i in range(n):
        email, ip = f"q5-{tag}-{i}@example.com", f"10.{len(tag)}.{i // 250}.{i % 250 + 1}"
        t = time.perf_counter()
        assert tc.post("/api/v1/auth/email/request", json={"email": email}, headers={"x-forwarded-for": ip}
                       ).status_code == 200
        ms.append((time.perf_counter() - t) * 1000)
        t = time.perf_counter()
        r = tc.post("/api/v1/auth/email/verify", json={"email": email, "code": code_from(sink[-1])},
                    headers={"x-forwarded-for": ip})
        ms.append((time.perf_counter() - t) * 1000)
        assert r.status_code == 200
    return ms


@pytest.mark.perf  # T18-R2 (D-67): a real-time 10,000-event replay beside live traffic; the perf profile only, never the default suite
@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_q5_q8_jrn17_replay_of_10000_keeps_sign_in_p95_and_live_lag(ident, monkeypatch, tmp_path):
    db, sink, _ = ident
    ids = ["acc_" + accounts.ulid() for _ in range(10_000)]
    db.identity_accounts.insert_many([{"_id": a, "email": f"q5r-{a.lower()}@example.com", "primary_identity": f"email_otp:q5r-{a.lower()}",
                                       "security_state": "ACTIVE",
                                       "security_version": 1, "identities_version": 0, "schema_v": 1} for a in ids])
    missed(db, ids)
    t = time.monotonic()
    run = plan()
    dry_s = time.monotonic() - t
    assert run["counts"]["would_apply"] == 10_000
    inspect(run["_id"])
    with TestClient(app(), headers=H) as tc:
        before = _sign_in_calls(tc, sink, "before")
        proc = subprocess.Popen([sys.executable, "-m", "modules.platform_events.ops", "replay", "--apply", run["_id"],
                                 "--operator", "tests", "--reason", "operator_test", "--fake-provider",
                                 str(tmp_path / "s.jsonl"), "--db", worker_db_name()], cwd=BACKEND,
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            while db[replay.RUNS].find_one({"_id": run["_id"]})["checkpoint"] < 100:
                time.sleep(0.05)
            during = _sign_in_calls(tc, sink, "during")
            ck = db[replay.RUNS].find_one({"_id": run["_id"]})["checkpoint"]
            lag = _live_lag_during_replay(db, monkeypatch)
            replay_rows_during_live = db[replay.RUNS].find_one({"_id": run["_id"]})["checkpoint"] - ck
        finally:
            proc.send_signal(signal.SIGTERM)
            proc.wait(timeout=30)
    delta = _p95(during) - _p95(before)
    print("Q-5", {"calls": len(before), "p95_before_ms": round(_p95(before), 2), "p95_during_ms": round(_p95(during), 2),
                  "delta_ms": round(delta, 2), "dry_run_10000_s": round(dry_s, 2), "replay_checkpoint_after": ck})
    print("Q-8", {"live_events": 200, "p95_lag_s": round(lag, 3), "replay_rows_while_live_open": replay_rows_during_live})
    assert len(before) == len(during) == 200 and delta <= 20  # Must +20 ms
    assert lag < 5  # Must 5 s (plan 2 s)


def _live_lag_during_replay(db, monkeypatch):
    accs = make(db, 200)
    Fake(monkeypatch)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)
    for k in ("DB_NAME", "IDENTITY_DB_NAME"):
        monkeypatch.setenv(k, worker_db_name())

    async def on():
        return True
    monkeypatch.setattr(worker, "workers_on", on)

    async def go(d):
        task = asyncio.create_task(worker.run_forever())
        for i in range(0, 200, 20):
            await asyncio.gather(*(security.lock(d, x, "compromised", "tests") for x in accs[i:i + 20]))
            await asyncio.sleep(0.2)
        t0 = time.monotonic()
        while (await d.events_receipts.count_documents({"entity_id": {"$in": accs}, "status": "applied"}) < 200
               and time.monotonic() - t0 < 30):
            await asyncio.sleep(0.05)
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
    arun(go)
    at = {o["_id"]: o["at"] for o in db.events_outbox.find({"entity_id": {"$in": accs}}, {"at": 1})}
    lags = [(r["sent_at"] - at[r["event_id"]]).total_seconds()
            for r in db.events_receipts.find({"entity_id": {"$in": accs}, "status": "applied"})]
    assert len(lags) == 200
    return _p95(lags)


# ---- Q-7: no personal data in runs, restrictions or audit records; the CLI refusals


def test_q7_runs_restrictions_and_audit_hold_ids_and_codes_only(ident):
    db, _, _ = ident
    a = make(db, 3)
    missed(db, a)
    restrictions.restrict(db, a[0], "privacy_request", "tests")
    inspect(plan()["_id"])
    ops.set_paused(db, ["replay"], True, "tests", "q7")
    for bad in (lambda: restrictions.restrict(db, a[1], "privacy_request", "someone@example.com"),
                lambda: restrictions.restrict(db, a[1], "because the user asked", "tests"),
                lambda: ops.set_paused(db, ["replay"], False, "tests", "asked by x@y.example")):
        with pytest.raises(SystemExit):
            bad()
    docs = [*db[replay.RUNS].find(), *db[restrictions.RESTRICTIONS].find(), *db[ops.CONTROL].find()]
    assert docs and not any("@" in json.dumps(x, default=str) for x in docs)
    run = db[replay.RUNS].find_one()
    assert set(run) == {"_id", "consumer", "from", "to", "state", "created_at", "expires_at", "by", "reason", "counts",
                        "left_to_live", "rows", "checkpoint", "results", "inspected_at", "inspected_by"}
    assert all(set(r) == {"event_id", "entity_id", "type", "rev", "plan"} for r in run["rows"])


def test_ops_cli_replay_and_restrict(ident):
    db, _, _ = ident
    [x] = make(db, 1)
    missed(db, [x])
    wide = cli("replay", "--dry-run", "--from=-8d", "--operator", "tests", "--reason", "operator_test")
    assert wide.returncode == 3 and json.loads(wide.stdout)["refused"] == "window_too_wide"
    ok = cli("replay", "--dry-run", "--from=-1d", "--operator", "tests", "--reason", "operator_test")
    run = json.loads(ok.stdout)
    assert ok.returncode == 0 and run["counts"]["would_apply"] == 1 and "@" not in ok.stdout
    r = cli("restrict", "--entity", x, "--reason", "privacy_request", "--operator", "tests")
    assert r.returncode == 0 and db[restrictions.RESTRICTIONS].count_documents({"_id": x}) == 1
    insp = json.loads(cli("replay", "--inspect", run["_id"], "--operator", "tests").stdout)
    assert insp["rows_by_plan"]["would_apply"] == [run_row for run_row in insp["rows_by_plan"]["would_apply"]]
    applied = json.loads(cli("replay", "--apply", run["_id"], "--operator", "tests", "--reason",
                             "operator_test").stdout)
    assert applied["results"] == {"skipped": 1}  # restricted after the dry run: re-checked at apply
    fake = cli("replay", "--apply", run["_id"], "--operator", "tests", "--fake-provider", "/tmp/x", db="tribe")
    assert fake.returncode == 3 and json.loads(fake.stdout)["refused"] == "test_db_only"
    assert not re.search("@", cli("status").stdout)


# ---- testing-agent iteration 16 regressions


def test_apply_keeps_its_lease_through_a_long_live_backlog_and_drops_no_row(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)
    monkeypatch.setattr(replay, "LEASE_TTL_S", 1.0)
    a = make(db, 3)
    missed(db, a[:2])
    run = plan()
    inspect(run["_id"])
    missed(db, a[2:], todo=True, at=NOW() - timedelta(minutes=1))  # live work the replay must wait for

    async def go(d):
        async def live_later():
            await asyncio.sleep(2.5)  # longer than the replay lease
            await consumer.consume_once(d, "live")
        task = asyncio.create_task(live_later())
        out = await replay.apply(d, run["_id"], "tests", "operator_test", "t", rate=10_000)
        await task
        return out
    out = arun(go)
    assert out["state"] == "applied" and out["results"] == {"applied": 2} and len(fake.sent) == 3


def test_a_busy_row_stops_the_apply_without_moving_the_checkpoint(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    monkeypatch.setattr(replay, "BUSY_TRIES", 2)
    [x] = make(db, 1)
    [e] = missed(db, [x])
    run = plan()
    inspect(run["_id"])

    async def owned(d):
        live = await leases.grant(d, consumer.KIND, "live", 5)
        await d.events_receipts.insert_one({"_id": f"{C}:{e}", "consumer": C, "event_id": e, "entity_id": x,
                                            "status": "claimed", "attempt": 0, "lease": live.slot,
                                            "claim": live.fence})
        return live
    live = arun(owned)
    assert refused(lambda: apply(run["_id"])) == "row_busy"
    assert db[replay.RUNS].find_one({"_id": run["_id"]})["checkpoint"] == 0 and fake.sent == []
    arun(lambda d: leases.release(d, live))  # the live attempt died: its claim may be taken over
    assert apply(run["_id"])["results"] == {"applied": 1} and len(fake.sent) == 1


def test_restriction_and_operator_inputs_hold_no_address_and_no_future_watermark(ident):
    db, _, _ = ident
    for bad in (lambda: restrictions.restrict(db, "someone@example.com", "privacy_request", "tests"),
                lambda: restrictions.restrict(db, "acc_X", "privacy_request", "tests", NOW() + timedelta(days=1))):
        with pytest.raises(SystemExit):
            bad()
    assert refused(lambda: arun(lambda d: replay.plan(d, C, NOW() - timedelta(hours=1), NOW(), "x@y.example",
                                                       "operator_test"))) == "bad_operator"
    assert db[restrictions.RESTRICTIONS].count_documents({}) == 0
