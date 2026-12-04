"""Tribe 13 P2 · CS-164: the idempotent security-notice consumer, with receipts.

REQ-6..REQ-9; JRN-4, JRN-5, JRN-6, JRN-9 (receipts and logs); Q-2, Q-4 and Q-6.
"""
import asyncio
import json
import re
import subprocess
import sys
import time
from pathlib import Path

import httpx
from motor.motor_asyncio import AsyncIOMotorClient

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.identity import accounts, security  # noqa: E402
from modules.identity.tests.support import ENV, ident, set_flag, worker_db_name  # noqa: E402,F401
from modules.integrations import state as integ_state  # noqa: E402
from modules.integrations.client import RetryableError  # noqa: E402
from modules.platform_events import consumer, leases, producer, relay, worker  # noqa: E402
from modules.platform_flags import store  # noqa: E402

RECEIPT_KEYS = {"_id", "consumer", "event_id", "entity_id", "type", "rev", "status", "attempt", "created_at",
                "holder", "lease", "claim", "updated_at", "reason", "called_at", "sent_at", "next_at",
                "version", "epoch", "stranded"}  # T14 P3: the claim's consumer version and pause epoch


def arun(fn):
    """Run `fn(d)` on the worker database in a fresh loop, with fresh flag and integration caches."""
    async def go():
        store.reset_cache()
        store._client = None
        integ_state.reset()
        c = AsyncIOMotorClient(ENV["MONGO_URL"], tz_aware=True, maxPoolSize=8)
        try:
            return await fn(c[worker_db_name()])
        finally:
            c.close()
    return asyncio.run(go())


class Fake:
    """The fake provider: records which receipt each send was for. `fail` raises before or instead of sending."""
    def __init__(self, monkeypatch, fail=None):
        self.sent, self.fail = [], list(fail or [])
        monkeypatch.setitem(consumer.PROVIDER, "send", self.send)

    async def send(self, to, subject, html):
        if self.fail:
            raise self.fail.pop(0)
        self.sent.append({"receipt": consumer.SENDING.get(), "to": to, "subject": subject, "html": html})


def make(db, n, domain="example.com"):
    ids = ["acc_" + accounts.ulid() for _ in range(n)]
    db.identity_accounts.insert_many([{"_id": a, "primary_identity": f"email_otp:t13p2-{a.lower()}@{domain}",
                                       "email": f"t13p2-{a.lower()}@{domain}", "age_state": "ADULT",
                                       "policy_epoch": 0, "security_state": "ACTIVE", "security_version": 0,
                                       "identities_version": 0, "schema_v": 1} for a in ids])
    return ids


async def method_added(d, acc):
    await d.identity_accounts.update_one({"_id": acc}, await producer.with_event(
        d, {"$inc": {"identities_version": 1}}, "identity.method_added", acc, "identities_version"))


async def move_and_consume(d, holder="t", passes=3):
    for _ in range(passes):
        fence = await relay.acquire(d, holder, 5)
        await relay.relay_once(d, fence, limit=1000)
        await relay.release(d, holder, fence)
        await consumer.consume_once(d, holder, limit=1000)


async def handle(d, row, holder):
    """One row under a fresh security_notice lease (P3: a receipt claim is a lease)."""
    lease = await leases.grant(d, consumer.KIND, holder, 5)
    try:
        return await consumer.handle(d, row, lease)
    finally:
        await leases.release(d, lease)


def receipt(db, acc, type_):
    return db.events_receipts.find_one({"entity_id": acc, "type": type_})


def assert_ids_only(doc):
    assert set(doc) <= RECEIPT_KEYS, set(doc) - RECEIPT_KEYS
    assert "@" not in json.dumps({k: v for k, v in doc.items() if not k.endswith("_at")}, default=str)


# ---- JRN-4, REQ-8, Q-6: one plain notice, receipt applied, nothing personal kept


def test_jrn4_lock_sends_one_plain_bilingual_notice_and_an_applied_receipt(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    [acc] = make(db, 1, "resend.dev")
    arun(lambda d: security.lock(d, acc, "compromised", "tests"))
    arun(move_and_consume)
    assert len(fake.sent) == 1
    mail = fake.sent[0]
    assert mail["to"] == db.identity_accounts.find_one({"_id": acc})["email"]  # the current main email
    assert mail["subject"].endswith("security notice")
    en, hi = consumer.LINES["identity.account_locked"]
    support_en, support_hi = consumer.SUPPORT
    assert f"<p style=\"font-family:Arial,sans-serif\">{en}. {support_en}</p>" in mail["html"]
    assert f"<p lang=\"hi\" style=\"font-family:Arial,sans-serif\">{hi}। {support_hi}</p>" in mail["html"]
    assert not re.search(r"\d|href|http|www\.", mail["html"])  # no links, no codes
    r = receipt(db, acc, "identity.account_locked")
    assert (r["status"], r["reason"], r["attempt"]) == ("applied", "sent", 1) and r["_id"] == mail["receipt"]
    assert_ids_only(r)
    assert "todo" not in db.events_outbox.find_one({"_id": r["event_id"]})
    # the replay (the same row again, and a whole pass) sends nothing
    row = db.events_outbox.find_one({"_id": r["event_id"]})
    assert arun(lambda d: handle(d, row, "again")) == "already"
    arun(move_and_consume)
    assert len(fake.sent) == 1 and db.events_receipts.count_documents({}) == 1


def test_receipts_are_unique_per_consumer_and_event(ident):
    db, _, _ = ident
    db.events_receipts.insert_one({"_id": "security_notice:evt_X"})
    try:
        db.events_receipts.insert_one({"_id": "security_notice:evt_X"})
        raise AssertionError("a second receipt was stored")
    except Exception as e:  # noqa: BLE001
        assert type(e).__name__ == "DuplicateKeyError"


# ---- JRN-6, REQ-9: order per entity by rev; superseded lock-family events are skipped


def test_jrn6_unlocked_before_locked_sends_no_stale_notice(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    [a, b] = make(db, 2)

    async def lock_unlock(d, acc):
        v = (await security.lock(d, acc, "compromised", "tests"))["security_version"]
        await security.unlock(d, acc, v, "tests")
    for acc in (a, b):
        arun(lambda d, acc=acc: lock_unlock(d, acc))

    async def move(d):
        fence = await relay.acquire(d, "t", 5)
        await relay.relay_once(d, fence)
    arun(move)
    # a: out-of-order replay, "unlocked" handled first, then "locked"
    rows = {o["type"]: o for o in db.events_outbox.find({"entity_id": a})}
    first = arun(lambda d: handle(d, rows["identity.account_unlocked"], "t"))
    second = arun(lambda d: handle(d, rows["identity.account_locked"], "t"))
    assert (first, second) == ("applied", "skipped")
    assert receipt(db, a, "identity.account_locked")["reason"] == "superseded"
    # b: in order in one pass: "locked" is already behind the current version, so only "unlocked" is told
    arun(lambda d: consumer.consume_once(d, "t"))
    assert receipt(db, b, "identity.account_locked")["reason"] == "superseded"
    assert receipt(db, b, "identity.account_unlocked")["status"] == "applied"
    unlocked_line = consumer.LINES["identity.account_unlocked"][0]
    assert len(fake.sent) == 2 and all(unlocked_line in m["html"] for m in fake.sent)


def test_method_events_are_facts_and_never_superseded(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    [acc] = make(db, 1)

    async def two(d):
        await method_added(d, acc)
        await d.identity_accounts.update_one({"_id": acc}, await producer.with_event(
            d, {"$inc": {"identities_version": 1}}, "identity.method_removed", acc, "identities_version"))
    arun(two)
    arun(move_and_consume)
    assert sorted(r["status"] for r in db.events_receipts.find()) == ["applied", "applied"] and len(fake.sent) == 2


# ---- REQ-8 on preview: non-test addresses refused; the shared quota protected


def test_preview_refuses_non_test_addresses_and_keeps_a_send_budget(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    [real] = make(db, 1, "campus.invalid")
    tests = make(db, 3)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 2)
    for acc in [real, *tests]:
        arun(lambda d, acc=acc: security.lock(d, acc, "compromised", "tests"))
    arun(move_and_consume)
    assert receipt(db, real, "identity.account_locked")["reason"] == "preview_refused"
    assert sorted(receipt(db, a, "identity.account_locked")["reason"] for a in tests) == [
        "preview_send_budget", "sent", "sent"]
    assert len(fake.sent) == 2 and not any(m["to"].endswith("campus.invalid") for m in fake.sent)


def test_no_main_email_is_skipped(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    [acc] = make(db, 1)
    db.identity_accounts.update_one({"_id": acc}, {"$unset": {"email": ""}})
    arun(lambda d: security.lock(d, acc, "compromised", "tests"))
    arun(move_and_consume)
    assert receipt(db, acc, "identity.account_locked")["reason"] == "no_main_email" and fake.sent == []


# ---- REQ-7: attempts count real outcomes; only a proven non-send is retried


def test_attempts_count_real_calls_and_only_proven_non_sends_retry(ident, monkeypatch):
    db, _, _ = ident
    [retry_acc, unknown_acc, gateway_acc] = make(db, 3)
    fake = Fake(monkeypatch, fail=[RuntimeError("email 429")])  # the throttle proves nothing was sent
    arun(lambda d: security.lock(d, retry_acc, "compromised", "tests"))
    arun(move_and_consume)
    r = receipt(db, retry_acc, "identity.account_locked")
    assert (r["status"], r["reason"], r["attempt"]) == ("retry", "provider_refused", 1) and fake.sent == []
    db.events_receipts.update_one({"_id": r["_id"]}, {"$set": {"next_at": r["created_at"]}})  # its wait is over
    db.events_outbox.update_one({"_id": r["event_id"]}, {"$unset": {"due_at": ""}})  # T14: the row's wait too
    arun(move_and_consume)
    r = receipt(db, retry_acc, "identity.account_locked")
    assert (r["status"], r["attempt"]) == ("applied", 2) and len(fake.sent) == 1

    for acc, err in ((unknown_acc, httpx.ReadTimeout("read timed out")), (gateway_acc, RetryableError("email 502"))):
        fake.fail = [err]  # the request may have arrived: never resent
        arun(lambda d, acc=acc: security.lock(d, acc, "compromised", "tests"))
        arun(move_and_consume)
        r = receipt(db, acc, "identity.account_locked")
        assert (r["status"], r["reason"], r["attempt"]) == ("failed", "outcome_unknown", 1) and len(fake.sent) == 1


def test_kill_switch_makes_no_call_and_counts_no_attempt(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    [acc] = make(db, 1)
    set_flag(db, "integrations.emergent_email", False)
    arun(lambda d: security.lock(d, acc, "compromised", "tests"))
    arun(move_and_consume)
    r = receipt(db, acc, "identity.account_locked")
    assert (r["status"], r["reason"], r["attempt"]) == ("retry", "provider_unavailable", 0) and fake.sent == []


# ---- Q-2, JRN-5: 200 events, crash injection (kill -9), 0 extra sends


def kill9_consumer(sends, point, nth, holder, ttl=0.5):
    r = subprocess.run([sys.executable, "-m", "modules.platform_events.consumer", "--db", worker_db_name(),
                        "--holder", holder, "--fake-provider", str(sends), "--claim-ttl", str(ttl),
                        "--crash-at", point, "--crash-after", str(nth)],
                       cwd=BACKEND, capture_output=True, text=True, timeout=120)
    time.sleep(ttl + 0.1)  # the dead consumer's claims run out
    return r.returncode, r.stdout[-300:] + r.stderr[-600:]


def test_q2_jrn5_200_events_crash_after_send_before_receipt_zero_extra_sends(ident, monkeypatch, tmp_path):
    db, _, _ = ident
    accs = make(db, 200)

    async def produce(d):
        for i, a in enumerate(accs):
            if i % 2:
                await method_added(d, a)
            else:
                await security.lock(d, a, "compromised", "tests")
        fence = await relay.acquire(d, "q2", 5)
        await relay.relay_once(d, fence, limit=1000)
        await relay.release(d, "q2", fence)
    arun(produce)
    sends = tmp_path / "sends.jsonl"
    plan = [("sent", 3), ("claimed", 5), ("sent", 9), ("sending", 4), ("applied", 6), ("sent", 1), ("sending", 7),
            ("sent", 12)]
    crashes = [(p, n, *kill9_consumer(sends, p, n, f"crash-{i}")) for i, (p, n) in enumerate(plan)]
    assert all(rc == -9 for _, _, rc, _ in crashes), crashes

    async def fake_send(to, subject, html):  # the recovery consumer writes to the same provider log
        with sends.open("a") as f:
            f.write(json.dumps({"receipt": consumer.SENDING.get()}) + "\n")
    monkeypatch.setitem(consumer.PROVIDER, "send", fake_send)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)

    async def recover(d):
        while await consumer.has_todo(d):
            await consumer.consume_once(d, "recovery", limit=1000, ttl=0.5)
            await asyncio.sleep(0.6)
    arun(recover)
    per = {}
    for line in sends.read_text().splitlines():
        rid = json.loads(line)["receipt"]
        per[rid] = per.get(rid, 0) + 1
    receipts = {r["_id"]: r for r in db.events_receipts.find()}
    extra = sum(n - 1 for n in per.values() if n > 1)
    assert extra == 0, {k: v for k, v in per.items() if v > 1}
    assert len(receipts) == 200 and all(r["status"] in consumer.FINAL for r in receipts.values())
    applied = [r for r in receipts.values() if r["status"] == "applied"]
    unknown = [r for r in receipts.values() if r["reason"] == "outcome_unknown"]
    assert all(per.get(r["_id"]) == 1 and r["attempt"] == 1 for r in applied)  # attempts = real calls
    assert all(r["attempt"] == 1 and per.get(r["_id"], 0) <= 1 for r in unknown)
    assert len(unknown) == sum(p in ("sent", "sending") for p, *_ in plan)  # exactly the crashes inside a send
    sent_then_died = sum(per.get(r["_id"], 0) for r in unknown)
    assert sent_then_died == sum(p == "sent" for p, *_ in plan)  # the CS-164 race: sent once, never again
    assert len(applied) + len(unknown) == 200 and db.events_outbox.count_documents({"todo": {"$exists": True}}) == 0
    for r in receipts.values():
        assert_ids_only(r)
    print("Q-2", {"events": 200, "kills": len(plan), "points": sorted({p for p, _ in plan}), "provider_sends":
                  sum(per.values()), "applied": len(applied), "outcome_unknown": len(unknown),
                  "sent_before_receipt_crashes": sent_then_died, "extra_sends": extra})


def test_consumer_cli_refuses_outside_test_databases():
    r = subprocess.run([sys.executable, "-m", "modules.platform_events.consumer", "--db", "tribe", "--holder", "x",
                        "--fake-provider", "/tmp/x.jsonl"], cwd=BACKEND, capture_output=True, text=True, timeout=30)
    assert r.returncode == 2 and "refused" in r.stdout


# ---- Q-4: p95 seconds from the commit to the notice being sent, fake provider, the real worker loop


def test_q4_lag_200_events_through_the_worker_loop(ident, monkeypatch, caplog):
    db, _, _ = ident
    accs = make(db, 200)
    fake = Fake(monkeypatch)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)
    for k in ("DB_NAME", "IDENTITY_DB_NAME"):
        monkeypatch.setenv(k, worker_db_name())

    async def on():
        return True
    monkeypatch.setattr(worker, "workers_on", on)

    async def go(d):
        task = asyncio.create_task(worker.run_forever())
        for i in range(0, 200, 20):  # 10 bursts of 20 security writes, 0.2 s apart
            await asyncio.gather(*(security.lock(d, a, "compromised", "tests") for a in accs[i:i + 20]))
            await asyncio.sleep(0.2)
        t0 = time.monotonic()
        while await d.events_receipts.count_documents({"status": "applied"}) < 200 and time.monotonic() - t0 < 60:
            await asyncio.sleep(0.05)
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
    with caplog.at_level("INFO", logger="platform_events"):
        arun(go)
    at = {o["_id"]: o["at"] for o in db.events_outbox.find({}, {"at": 1})}
    lags = sorted((r["sent_at"] - at[r["event_id"]]).total_seconds() for r in db.events_receipts.find({"status": "applied"}))
    q = lambda p: round(lags[min(len(lags) - 1, int(p * len(lags)))], 3)  # noqa: E731
    print("Q-4", {"events": len(lags), "p50_s": q(0.5), "p95_s": q(0.95), "p99_s": q(0.99), "max_s": round(lags[-1], 3)})
    assert len(lags) == 200 and len(fake.sent) == 200
    assert q(0.95) < 30  # Must (Plan 5 s)
    assert "@" not in caplog.text  # Q-6: the logs hold counts only
