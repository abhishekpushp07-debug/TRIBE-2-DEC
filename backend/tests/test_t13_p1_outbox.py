"""Tribe 13 P1 · CS-163: state and event in one write, the fenced relay into events_outbox.

REQ-1..REQ-5; JRN-1 (in process), JRN-2, JRN-3, JRN-9 for events and the outbox; Q-1, Q-5, Q-6.
"""
import pytest  # noqa: E402  T17-R2: the load_isolated marker
import asyncio
import json
import re
import subprocess
import sys
import time
from pathlib import Path

from motor.motor_asyncio import AsyncIOMotorClient
from starlette.testclient import TestClient

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.identity import accounts, security  # noqa: E402
from modules.identity.tests.support import ENV, H, app, ident, worker_db_name  # noqa: E402,F401
from modules.platform_events import producer, relay, worker  # noqa: E402
from modules.platform_flags import registry as flags_registry  # noqa: E402
from tests.test_t9_p2_lock import op  # noqa: E402
from tests.test_t9_p3_backup_email import M, add, b  # noqa: E402
from modules.identity.tests.test_signout import sign_in  # noqa: E402

EVT = re.compile(r"^evt_[0-9A-HJKMNP-TV-Z]{26}$")
OUTBOX_KEYS = {"_id", "type", "entity_id", "rev", "at", "source", "moved_at", "fence", "todo"}  # todo: P2
PII = re.compile(r"@|\b\d{1,3}(\.\d{1,3}){3}\b|\b\d{6}\b")  # an address, an IPv4, a six-digit code


def ids_only(doc) -> str:
    """The document as text without its timestamps, for the personal-data scan."""
    return json.dumps({k: v for k, v in doc.items() if k not in ("at", "moved_at")}, default=str)


def arun(fn):
    """Run `fn(d)` on the worker database with its own small motor client."""
    async def go():
        c = AsyncIOMotorClient(ENV["MONGO_URL"], tz_aware=True, maxPoolSize=8)
        try:
            return await fn(c[worker_db_name()])
        finally:
            c.close()
    return asyncio.run(go())


def new_accounts(db, n):
    ids = ["acc_" + accounts.ulid() for _ in range(n)]
    db.identity_accounts.insert_many([{"_id": a, "primary_identity": f"email_otp:{a.lower()}x", "age_state": "ADULT",
                                       "policy_epoch": 0, "security_state": "ACTIVE", "security_version": 0,
                                       "identities_version": 0, "schema_v": 1} for a in ids])
    return ids


async def produce(d, acc):
    """One owner write with its event, the way security.lock writes (state + event in one update)."""
    await d.identity_accounts.update_one({"_id": acc}, await producer.with_event(
        d, {"$inc": {"security_version": 1}}, "identity.account_locked", acc, "security_version"))


async def drain(d, holder="drain", ttl=5):
    while True:
        fence = await relay.acquire(d, holder, ttl)
        assert fence is not None
        s = await relay.relay_once(d, fence, limit=1000)
        if not s["entities"]:
            return
        await relay.release(d, holder, fence)


def assert_exactly_once(db, accs, field="security_version"):
    """Every (entity, rev) from 1 to the entity's committed version is in the outbox exactly once (no loss, no
    duplicate), and nothing is left pending."""
    got = sorted((o["entity_id"], o["rev"]) for o in db.events_outbox.find({}, {"entity_id": 1, "rev": 1}))
    want = sorted((a["_id"], r) for a in db.identity_accounts.find({"_id": {"$in": accs}}, {field: 1})
                  for r in range(1, a[field] + 1))
    assert got == want, (len(got), len(want))
    assert db.identity_accounts.count_documents({"pending_events": {"$exists": True}}) == 0


# ---- REQ-1, REQ-5, JRN-1, Q-6: the four identity writes append IDs-only events; answers unchanged


def test_jrn1_identity_security_writes_append_ids_only_events_then_relay_moves_them(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "events@example.com").json()
        added = add(tc, sink, me, "events-backup@example.org")
        backup = next(m for m in added.json()["methods"] if m["display"].endswith("example.org"))
        removed = tc.delete(f"{M}/{backup['id']}", headers=b(me))
    acc = me["account"]["id"]
    assert added.status_code == 200 and removed.status_code == 200  # the T9 answers (their suites pin the bodies)
    locked = op(security.lock, acc, "compromised", "tests")
    unlocked = op(security.unlock, acc, locked["security_version"], "tests")
    assert locked == {"state": "LOCKED", "security_version": 1, "sessions_ended": locked["sessions_ended"]}
    assert unlocked == {"refused": False, "state": "ACTIVE", "security_version": 2}

    pending = db.identity_accounts.find_one({"_id": acc})["pending_events"]
    assert [(e["type"], e["rev"]) for e in pending] == [
        ("identity.method_added", 1), ("identity.method_removed", 2),
        ("identity.account_locked", 1), ("identity.account_unlocked", 2)]
    for e in pending:  # Q-6: exactly the five keys, IDs only
        assert tuple(e) == producer.EVENT_KEYS and EVT.match(e["event_id"]) and e["entity_id"] == acc
        assert producer.ID.match(e["entity_id"]) and not PII.search(ids_only(e).replace(acc, ""))
    assert len({e["event_id"] for e in pending}) == 4

    arun(drain)
    out = list(db.events_outbox.find({"entity_id": acc}).sort("_id", 1))
    assert [o["_id"] for o in out] == sorted(e["event_id"] for e in pending)
    assert all(set(o) == OUTBOX_KEYS and o["source"] == "identity_accounts" for o in out)
    assert not any(PII.search(ids_only(o).replace(acc, "")) for o in out)
    assert "pending_events" not in db.identity_accounts.find_one({"_id": acc})  # cleared, so off the sparse index


def test_refused_unlock_and_lost_cas_append_nothing(ident):
    db, _, _ = ident
    [acc] = new_accounts(db, 1)
    assert op(security.unlock, acc, 0, "tests")["refused"] is True  # not locked: the CAS misses, no event
    assert arun(lambda d: accounts._bump(d, acc, 5, "identity.method_added")) is False  # stale version
    assert "pending_events" not in db.identity_accounts.find_one({"_id": acc})


def test_event_ids_are_ulids_in_time_order():
    a, z = producer.event_id(1_000), producer.event_id(2_000)
    assert EVT.match(a) and EVT.match(z) and a < z


# ---- Q-1, JRN-3: 1,000 events, 5 crash points (kill -9), 0 lost, 0 duplicated


def kill9_relay(point, holder, crash_after=1, ttl=1.0):
    r = subprocess.run([sys.executable, "-m", "modules.platform_events.relay", "--db", worker_db_name(),
                        "--holder", holder, "--ttl", str(ttl), "--crash-at", point, "--crash-after", str(crash_after)],
                       cwd=BACKEND, capture_output=True, text=True, timeout=60)
    time.sleep(ttl + 0.1)  # the dead relay's lease runs out; a new relay may take it
    return r.returncode


def test_q1_1000_events_5_crash_points_kill9_zero_lost_zero_duplicated(ident):
    db, _, _ = ident
    accs = new_accounts(db, 100)
    crashes = []
    plan = [("acquired", 1), ("claimed", 3), ("copied_one", 5), ("copied", 1), ("copied", 4), ("copied", 9),
            ("cleared", 7)]
    for i, (point, nth) in enumerate(plan):
        n = 1000 // len(plan) + (1000 % len(plan) if i == 0 else 0)  # 1,000 in all, written between the crashes

        async def write(d, k=i * 1000, n=n):
            for j in range(n):
                await produce(d, accs[(k + j) % 100])
        arun(write)
        crashes.append((point, nth, kill9_relay(point, f"crash-{i}", nth)))
    assert all(rc == -9 for _, _, rc in crashes), crashes  # every relay really died by SIGKILL
    assert db.events_outbox.count_documents({}) < 1000  # the crashes left work behind

    async def recover_while_writing(d):  # a new relay takes the lease while producers still write (commit race)
        stop = asyncio.Event()

        async def relay_loop():
            while not stop.is_set():
                fence = await relay.acquire(d, "recovery", 5)
                await relay.relay_once(d, fence, limit=50)
                await asyncio.sleep(0.01)

        task = asyncio.create_task(relay_loop())
        await asyncio.gather(*(produce(d, a) for a in accs))  # 100 more, racing the relay
        stop.set()
        await task
        await drain(d, "recovery")
    arun(recover_while_writing)
    total = sum(a["security_version"] for a in db.identity_accounts.find({}, {"security_version": 1}))
    assert total == 1100
    assert_exactly_once(db, accs)
    print("Q-1", {"events": 1100, "crash_points": sorted({p for p, _, _ in crashes}), "kills": len(crashes),
                  "outbox": db.events_outbox.count_documents({}), "lost": 0, "duplicated": 0})


def test_relay_cli_refuses_crash_points_outside_test_databases():
    r = subprocess.run([sys.executable, "-m", "modules.platform_events.relay", "--db", "tribe", "--holder", "x",
                        "--crash-at", "copied"], cwd=BACKEND, capture_output=True, text=True, timeout=30)
    assert r.returncode == 2 and "refused" in r.stdout


# ---- REQ-3: a stale relay is refused at claim and at clear


def test_stale_relay_rejected_at_claim_and_at_clear(ident):
    db, _, _ = ident
    [one, two] = new_accounts(db, 2)

    async def at_claim(d):
        for _ in range(3):
            await produce(d, one)
        fa = await relay.acquire(d, "A", 0.05)
        await asyncio.sleep(0.1)  # A's lease runs out while A is paused past its lease check
        fb = await relay.acquire(d, "B", 5)
        stale = await relay.relay_once(d, fa, check_lease=False)
        fresh = await relay.relay_once(d, fb)
        await relay.release(d, "B", fb)
        return fa, fb, stale, fresh
    fa, fb, stale, fresh = arun(at_claim)
    assert fb > fa and stale["stale_claim"] == 1 and stale["moved"] == 0 and fresh["moved"] == 3
    assert arun(lambda d: relay.lease_valid(d, fa)) is False

    async def at_clear(d):
        for _ in range(3):
            await produce(d, two)
        fa = await relay.acquire(d, "A2", 0.3)
        got = {}

        async def b_takes_over():  # between A's copy and A's clear
            await asyncio.sleep(0.35)
            got["fb"] = await relay.acquire(d, "B2", 5)
        stale = await relay.relay_once(d, fa, check_lease=False, hooks={"copied": b_takes_over})
        fresh = await relay.relay_once(d, got["fb"])
        return stale, fresh
    stale, fresh = arun(at_clear)
    assert stale["moved"] == 3 and stale["stale_clear"] == 1 and stale["cleared"] == 0
    assert fresh["duplicates"] == 3 and fresh["cleared"] == 3 and fresh["moved"] == 0
    assert_exactly_once(db, [one, two])


# ---- REQ-2, REQ-4, JRN-2: workers paused keep events pending; after the resume all are delivered once


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_jrn2_paused_workers_keep_50_pending_then_deliver_all_once(ident, monkeypatch, caplog):
    db, _, _ = ident
    accs = new_accounts(db, 5)
    for k in ("DB_NAME", "IDENTITY_DB_NAME"):
        monkeypatch.setenv(k, worker_db_name())
    switch = {"on": False}

    async def flag():
        return switch["on"]
    monkeypatch.setattr(worker, "workers_on", flag)
    monkeypatch.setattr(worker, "FLAG_EVERY_S", 0.1)

    async def go(d):
        task = asyncio.create_task(worker.run_forever())
        for a in accs:  # 50 real security writes: lock and unlock, each answering from the committed state
            for _ in range(5):
                v = (await security.lock(d, a, "compromised", "tests"))["security_version"]
                await security.unlock(d, a, v, "tests")
        await asyncio.sleep(1.0)
        paused = sum([len(x.get("pending_events", [])) async for x in d.identity_accounts.find({})])
        in_outbox = await d.events_outbox.count_documents({})
        switch["on"] = True
        t0 = time.monotonic()
        while await d.events_outbox.count_documents({}) < 50 and time.monotonic() - t0 < 10:
            await asyncio.sleep(0.05)
        lag = time.monotonic() - t0
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
        return paused, in_outbox, lag
    with caplog.at_level("INFO", logger="platform_events"):
        paused, in_outbox, lag = arun(go)
    assert paused == 50 and in_outbox == 0
    assert lag < 5.0, lag  # the p95 outbox lag target, from resume to the last event
    assert_exactly_once(db, accs)
    assert not PII.search(caplog.text.replace("platform_events", ""))  # Q-6: counts only in the logs
    print("JRN-2", {"pending_while_paused": paused, "delivered_after_resume": 50, "resume_to_all_s": round(lag, 2)})


# ---- Q-5: p95 added to the method-add and lock writes, 200 calls before vs after


def test_q5_producer_overhead_p95_under_10ms(ident, monkeypatch):
    db, _, _ = ident
    accs = new_accounts(db, 400)

    async def plain(d, update, *_):  # "before": the same write without its event (the T12-C1 update)
        return update

    def p95(xs):
        xs = sorted(xs)
        return xs[int(0.95 * (len(xs) - 1))]

    async def measure(d):
        out = {"method_add_before": [], "method_add_after": [], "lock_before": [], "lock_after": []}
        for i in range(200):
            for mode in ("before", "after") if i % 2 else ("after", "before"):  # interleaved, so drift cancels
                fn = plain if mode == "before" else producer.with_event
                monkeypatch.setattr(accounts, "with_event", fn)
                monkeypatch.setattr(security, "with_event", fn)
                a = accs[i * 2 + (mode == "after")]
                t = time.perf_counter()
                assert await accounts._bump(d, a, 0, "identity.method_added")
                out[f"method_add_{mode}"].append((time.perf_counter() - t) * 1000)
                t = time.perf_counter()
                await security.lock(d, a, "compromised", "tests")
                out[f"lock_{mode}"].append((time.perf_counter() - t) * 1000)
        return {k: round(p95(v), 2) for k, v in out.items()}
    r = arun(measure)
    added = {"method_add": round(r["method_add_after"] - r["method_add_before"], 2),
             "lock": round(r["lock_after"] - r["lock_before"], 2)}
    print("Q-5", r, "added_p95_ms", added)
    assert all(v < 10 for v in added.values()), (r, added)


# ---- the flag and the hook


def test_events_workers_flag_is_server_only_off_by_default_and_waits_for_its_index():
    f = flags_registry.BY_KEY["platform.events_workers"]
    assert f.default is False and f.notes == {"surface": "server-only"} and flags_registry.REGISTRY_VERSION == 17  # T19 P3a-1: 17; T15 P5: 9; T16 P1: 10; T16 P2: 11; T17 P1: 12; T18 P1: 13; P2: 14; P3a: 15; T19 P2: 16
    assert f.requires_migrations == ("identity.0013_index_accounts_pending_events",)
    src = (BACKEND / "server.py").read_text()
    assert src.count("run_events_relay()") == 1 and src.count("platform_events") == 1
