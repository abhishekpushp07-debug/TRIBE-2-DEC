"""Tribe 13 P3 · CS-165: leased, fenced background tasks with attempt-scoped output; the operator command line.

REQ-10..REQ-12; JRN-7, JRN-8; Q-3; the D-46 condition (the send budget is preview-only); the support line.
"""
import pytest  # noqa: E402  T17-R2: the load_isolated marker
import asyncio
import json
import os
import re
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import dotenv_values
from motor.motor_asyncio import AsyncIOMotorClient

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.identity import security  # noqa: E402
from modules.identity.tests.support import ident, worker_db_name  # noqa: E402,F401
from modules.platform_events import consumer, leases, ops, relay, tasks, worker  # noqa: E402
from modules.platform_flags import store  # noqa: E402
from modules.platform_flags.evaluate import Context, evaluate  # noqa: E402
from modules.platform_flags.registry import MIN_APP_VERSION  # noqa: E402
from tests.test_t13_p1_outbox import new_accounts, produce  # noqa: E402
from tests.test_t13_p2_consumer import Fake, arun, make, move_and_consume, receipt  # noqa: E402

K = consumer.KIND


# ---- REQ-10: fence up on every grant, heartbeat, bounded expiry, at most N per kind


def test_req10_fence_rises_on_every_grant_heartbeat_keeps_it_and_expiry_is_bounded(ident):
    async def go(d):
        a1 = await leases.grant(d, "relay", "A", 0.2)
        assert await leases.heartbeat(d, a1, 0.2) and await leases.live(d, a1.slot, a1.fence)
        a2 = await leases.grant(d, "relay", "A", 0.2)  # a renewal is a new grant: a higher fence
        assert a2.fence == a1.fence + 1 and not await leases.live(d, a1.slot, a1.fence)
        assert not await leases.heartbeat(d, a1, 0.2)  # the old attempt can't extend
        long = await leases.grant(d, "relay", "A", 3600)
        until = (await d.events_leases.find_one({"_id": "relay"}))["lease_until"]
        assert until <= datetime.now(timezone.utc) + timedelta(seconds=leases.MAX_TTL_S + 1)  # bounded
        await leases.release(d, long)
        b = await leases.grant(d, "relay", "B", 0.1)
        await asyncio.sleep(0.15)
        assert not await leases.heartbeat(d, b, 5)  # expired: no resurrection by heartbeat
        c = await leases.grant(d, "relay", "C", 5)
        assert c.fence == b.fence + 1
        await leases.release(d, c)
    arun(go)


def test_req10_req12_at_most_n_leases_per_kind_and_exactly_one_relay(ident):
    async def go(d):
        r1 = await leases.grant(d, "relay", "A", 5)
        assert await leases.grant(d, "relay", "B", 5) is None  # exactly one relay per environment
        n1, n2 = await leases.grant(d, K, "A", 5), await leases.grant(d, K, "B", 5)
        assert {n1.slot, n2.slot} == set(leases.slots(K)) and len(leases.slots(K)) == leases.KINDS[K] == 2
        assert await leases.grant(d, K, "C", 5) is None  # N = 2 concurrent leases
        again = await leases.grant(d, K, "A", 5)
        assert again.slot == n1.slot and again.fence == n1.fence + 1  # a holder renews its own slot
        for x in (r1, again, n2):
            await leases.release(d, x)
        return await leases.table(d)
    table = arun(go)
    assert [t["slot"] for t in table] == ["relay", f"{K}:0", f"{K}:1", "replay", "security_state", "storage_sweeper", "erasure", "safety_triage", "safety_actions", "safety_deadlines", "revocation_fanout"] and not any(t["live"] for t in table)


# ---- REQ-11, JRN-7, Q-3: 100 forced lease expiries, 0 stale outputs published


def test_q3_jrn7_100_forced_expiries_only_the_live_attempt_publishes(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)
    accs = make(db, 100)
    for a in accs[1::4]:  # scenario b: no main email, so both attempts would stage "skipped"
        db.identity_accounts.update_one({"_id": a}, {"$unset": {"email": ""}})

    async def setup(d):
        for a in accs:
            await security.lock(d, a, "compromised", "tests")
        fence = await relay.acquire(d, "q3", 5)
        await relay.relay_once(d, fence, limit=1000)
        await relay.release(d, "q3", fence)
    arun(setup)
    points = ["sent", "claimed", "claimed", "sending"]  # a: after the send; b, c: before deciding; d: committed
    results, staged_after = [], []

    async def rounds(d):
        for i, a in enumerate(accs):
            row = await d.events_outbox.find_one({"entity_id": a})
            old = await leases.grant(d, K, f"old-{i}", 0.05)

            async def pause():
                await asyncio.sleep(0.14)  # the old attempt keeps going after its lease has expired

            async def new_attempt():
                await asyncio.sleep(0.08)
                new = await leases.grant(d, K, f"new-{i}", 5)
                out = await consumer.handle(d, row, new)
                await leases.release(d, new)
                return new, out
            old_out, (new, new_out) = await asyncio.gather(
                consumer.handle(d, row, old, hooks={points[i % 4]: pause}), new_attempt())
            r = await d.events_receipts.find_one({"_id": f"{K}:{row['_id']}"})
            results.append({"point": points[i % 4], "old": old_out, "new": new_out, "old_fence": old.fence,
                            "new": (new.slot, new.fence), "published_by": (r["lease"], r["claim"]),
                            "status": r["status"], "reason": r["reason"]})
            staged_after.append(await d[tasks.STAGED].count_documents({}))
    arun(rounds)
    stale_published = [x for x in results if x["published_by"] != x["new"]]
    assert stale_published == [] and len(results) == 100  # Q-3: 0 stale outputs published
    assert all(x["old"] in ("stale", "busy") for x in results)  # every old attempt was refused
    assert all(n == 0 for n in staged_after)  # stale stages cleaned at once, in every round
    per = {}
    for m in fake.sent:
        per[m["receipt"]] = per.get(m["receipt"], 0) + 1
    assert all(v == 1 for v in per.values())  # never two notices for one event
    by = {p: sorted({(x["status"], x["reason"]) for x in results if x["point"] == p}) for p in set(points)}
    assert by["sent"] == [("failed", "outcome_unknown")]  # the old attempt sent; the new one never resends
    assert by["sending"] == [("failed", "outcome_unknown")]  # committed, but its lease ran out: it never called
    assert set(by["claimed"]) == {("applied", "sent"), ("skipped", "no_main_email")}
    print("Q-3", {"forced_expiries": 100, "stale_published": len(stale_published),
                  "old_attempts_refused": sum(x["old"] in ("stale", "busy") for x in results),
                  "max_staged_after_round": max(staged_after), "notices": len(fake.sent),
                  "outcomes": {p: v for p, v in by.items()}})


def test_stale_publish_is_rejected_even_before_anyone_takes_over(ident):
    db, _, _ = ident
    db.events_receipts.insert_one({"_id": "r1", "status": "claimed", "lease": f"{K}:0", "claim": 1})

    async def go(d):
        old = await leases.grant(d, K, "old", 0.05)
        await d.events_receipts.update_one({"_id": "r1"}, {"$set": {"lease": old.slot, "claim": old.fence}})
        await asyncio.sleep(0.1)  # expired; no one has taken over
        return await tasks.publish(d, "events_receipts", "r1", old, {"status": "claimed"}, {"status": "applied"})
    assert arun(go) is False
    assert db.events_receipts.find_one({"_id": "r1"})["status"] == "claimed"
    assert db[tasks.STAGED].count_documents({}) == 0


def test_orphaned_stages_are_swept_on_the_next_pass_that_finds_one(ident):
    db, _, _ = ident
    old = datetime.now(timezone.utc) - timedelta(seconds=3 * leases.MAX_TTL_S)
    db[tasks.STAGED].insert_one({"_id": "x@s#1", "task": "x", "kind": K, "fence": 1, "staged_at": old})
    assert arun(lambda d: tasks.sweep(d, K)) == 1 and db[tasks.STAGED].count_documents({}) == 0
    assert arun(lambda d: tasks.sweep(d, K)) == 0


# ---- REQ-12, JRN-8: pause at a safe point, resume, status; production off; idle writes nothing


def test_jrn8_pause_stops_the_relay_at_a_safe_point_and_resume_continues(ident):
    db, _, _ = ident
    accs = new_accounts(db, 12)

    async def go(d):
        for a in accs:
            for _ in range(3):
                await produce(d, a)
        fence = await relay.acquire(d, "ops", 5)
        lease = leases.Lease("relay", "relay", "ops", fence)
        guard = worker._Guard(d, "relay", lease)
        guard.read -= 10  # read the pause state at every safe point in this test
        cleared = {"n": 0}

        def count():
            cleared["n"] += 1
            if cleared["n"] == 5:  # the operator pauses while the pass is running
                ops.set_paused(db, ["relay"], True, "tests", "JRN-8")
            guard.read -= 10
        first = await relay.relay_once(d, fence, stop=guard, hooks={"cleared": count})
        pending_mid = await d.identity_accounts.count_documents(relay.PENDING)
        partial = [x async for x in d.identity_accounts.find(relay.PENDING, {"pending_events": 1})
                   if len(x["pending_events"]) != 3]
        ops.set_paused(db, ["relay"], False, "tests", "JRN-8 done")
        second = await relay.relay_once(d, fence, limit=1000)
        await relay.release(d, "ops", fence)
        return first, pending_mid, partial, second
    first, pending_mid, partial, second = arun(go)
    assert first["stopped"] == 1 and first["cleared"] == 15 and pending_mid == 7  # 5 whole entities, then stop
    assert partial == []  # a safe point: no entity half-moved
    assert second["cleared"] == 21 and db.events_outbox.count_documents({}) == 36
    audit = db[ops.CONTROL].find_one({"_id": "relay"})["audit"]
    assert [e["paused"] for e in audit] == [True, False] and audit[0]["by"] == "tests"


def run_ops(*args, app_url=None):
    env = dict(os.environ)
    if app_url:
        env["APP_URL"] = app_url
    return subprocess.run([sys.executable, "-m", "modules.platform_events.ops", *args], cwd=BACKEND, env=env,
                          capture_output=True, text=True, timeout=60)


def test_jrn8_ops_cli_status_pause_resume_and_no_http_route(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    accs = make(db, 3)
    for a in accs:
        arun(lambda d, a=a: security.lock(d, a, "compromised", "tests"))
    st = run_ops("status", "--db", worker_db_name())
    assert st.returncode == 0, st.stderr[-500:]
    s = json.loads(st.stdout)
    assert s["environment"] == "preview" and s["pending"]["entities"] == 3 and s["pending"]["events"] == 3
    assert s["lag_s"]["oldest_pending_event"] is not None and {x["slot"] for x in s["leases"]} == {
        "relay", f"{K}:0", f"{K}:1", "replay", "security_state", "storage_sweeper", "erasure", "safety_triage", "safety_actions", "safety_deadlines", "revocation_fanout"}  # T20 P3a-2; T14 replay; T15 P5 security_state; T16 P3 storage_sweeper; T18 P3b-1; T19 P2
    assert not re.search(r"@", st.stdout)  # Q-6: IDs and counts only
    assert run_ops("pause", "--db", worker_db_name()).returncode == 2  # operator and reason are required
    p = run_ops("pause", "--kind", "all", "--operator", "tests", "--reason", "JRN-8", "--db", worker_db_name())
    assert p.returncode == 0 and json.loads(run_ops("status", "--db", worker_db_name()).stdout)["paused"] == {
        "relay": True, K: True, "replay": True, "security_state": True, "storage_sweeper": True, "erasure": True, "safety_triage": True, "safety_actions": True, "safety_deadlines": True, "revocation_fanout": True}  # T20 P3a-2; T15 P5, T16 P3, T18 P3b-1, T19 P2
    arun(move_and_consume)  # a direct pass still works; the paused flag is the workers' safe point
    r = run_ops("resume", "--kind", "all", "--operator", "tests", "--reason", "JRN-8", "--db", worker_db_name())
    s = json.loads(run_ops("status", "--db", worker_db_name()).stdout)
    assert r.returncode == 0 and s["paused"] == {"relay": False, K: False, "replay": False, "security_state": False, "storage_sweeper": False, "erasure": False, "safety_triage": False, "safety_actions": False, "safety_deadlines": False, "revocation_fanout": False} and len(fake.sent) == 3
    assert s["pending"]["outbox_open"][K] == 0 and s["lag_s"]["sample"] == 3
    import server  # noqa: PLC0415 - command line only: no route mentions the events platform
    assert not [r.path for r in server.app.routes if "event" in getattr(r, "path", "")]


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_jrn8_paused_worker_moves_nothing_then_resume_delivers(ident, monkeypatch):
    db, _, _ = ident
    accs = make(db, 4)
    fake = Fake(monkeypatch)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)
    for k in ("DB_NAME", "IDENTITY_DB_NAME"):
        monkeypatch.setenv(k, worker_db_name())

    async def on():
        return True
    monkeypatch.setattr(worker, "workers_on", on)
    ops.set_paused(db, ["relay", K], True, "tests", "JRN-8")

    async def go(d):
        task = asyncio.create_task(worker.run_forever())
        for a in accs:
            await security.lock(d, a, "compromised", "tests")
        await asyncio.sleep(1.2)
        held = (await d.identity_accounts.count_documents(relay.PENDING), await d.events_outbox.count_documents({}))
        ops.set_paused(db, ["relay", K], False, "tests", "JRN-8 resume")
        t0 = time.monotonic()
        while await d.events_receipts.count_documents({"status": "applied"}) < 4 and time.monotonic() - t0 < 10:
            await asyncio.sleep(0.05)
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
        return held, time.monotonic() - t0
    (pending, outbox), resumed_s = arun(go)
    assert (pending, outbox) == (4, 0) and len(fake.sent) == 4 and resumed_s < 5


def _writes(db) -> int:
    top = db.client.admin.command("top")["totals"]
    return sum(v[op]["count"] for ns, v in top.items() if ns.startswith(db.name + ".")
               for op in ("insert", "update", "remove"))


def test_idle_and_paused_workers_write_nothing(ident, monkeypatch):
    db, _, _ = ident
    for k in ("DB_NAME", "IDENTITY_DB_NAME"):
        monkeypatch.setenv(k, worker_db_name())

    async def on():
        return True
    monkeypatch.setattr(worker, "workers_on", on)
    [acc] = new_accounts(db, 1)

    async def go(d):
        task = asyncio.create_task(worker.run_forever())
        await asyncio.sleep(0.3)
        w0 = _writes(db)
        await asyncio.sleep(1.5)  # idle: nothing pending, nothing to do
        idle = _writes(db) - w0
        ops.set_paused(db, ["relay", K], True, "tests", "idle check")
        await produce(d, acc)
        w1 = _writes(db)
        await asyncio.sleep(1.5)  # paused with work waiting
        paused = _writes(db) - w1
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
        return idle, paused
    idle, paused = arun(go)
    assert (idle, paused) == (0, 0)


def test_jrn8_production_workers_are_off_until_approval():
    env = dotenv_values(BACKEND / ".env")

    async def go():
        store.reset_cache()
        store._client = None
        os.environ.setdefault("MONGO_URL", env["MONGO_URL"])
        snap = await store.snapshot()
        now = datetime.now(timezone.utc)
        return {e: evaluate(worker.KEY, Context(environment=e, campus=None, app_version=MIN_APP_VERSION,
                                                 account=None), snap, now) for e in ("preview", "production")}
    old = os.environ.get("FLAGS_DB_NAME")
    os.environ["FLAGS_DB_NAME"] = env["DB_NAME"]  # the real preview flag store
    try:
        got = asyncio.run(go())
    finally:
        if old is None:
            os.environ.pop("FLAGS_DB_NAME", None)
        else:
            os.environ["FLAGS_DB_NAME"] = old
        store.reset_cache()
        store._client = None
    assert got == {"preview": True, "production": False}


# ---- D-46: the send budget is preview-only; the support line


def test_d46_send_budget_applies_on_preview_only(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 1)
    outcome = {}
    for env in ("production", "unknown", "preview"):
        monkeypatch.setattr(consumer, "environment", lambda env=env: env)
        tests, [real] = make(db, 3), make(db, 1, "campus.invalid")
        db.events_receipts.delete_many({})
        for a in [*tests, real]:
            arun(lambda d, a=a: security.lock(d, a, "compromised", "tests"))
        arun(move_and_consume)
        outcome[env] = sorted(receipt(db, a, "identity.account_locked")["reason"] for a in [*tests, real])
    assert outcome["production"] == ["sent"] * 4  # no budget and no domain refusal in production
    assert outcome["unknown"] == ["preview_refused", "sent", "sent", "sent"]  # refusal outside production; no budget
    assert outcome["preview"] == ["preview_refused", "preview_send_budget", "preview_send_budget", "sent"]
    assert len(fake.sent) == 4 + 3 + 1


def test_every_notice_ends_with_the_support_line_and_has_no_link():
    os.environ.setdefault("EMAIL_FROM_NAME", "Tribe")
    en_support, hi_support = consumer.SUPPORT
    assert en_support == "If this wasn't you, contact support"
    for type_, (en, hi) in consumer.LINES.items():
        _, html = consumer.notice(type_)
        assert f">{en}. {en_support}</p>" in html and f">{hi}। {hi_support}</p>" in html
        assert not re.search(r"href|http|www\.|\d", html)
