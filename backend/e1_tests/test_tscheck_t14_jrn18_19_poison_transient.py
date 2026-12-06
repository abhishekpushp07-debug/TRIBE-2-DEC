"""T14 JRN-18 + JRN-19 / Q-4: poison and transient failures (harness DB, fake provider, the real consumer pass).
- unknown_type / bad_shape / missing_entity -> events_dlq on the first attempt, 0 provider calls, entry holds only
  IDs, type, reason, attempts (+ state/at/updated_at/audit bookkeeping), no address.
- a repeated transient provider failure backs off (due_at in the future) and is dead-lettered `retries_exhausted`
  after exactly 5 real calls (attempts == real calls)."""
import httpx

import t14b
from t13 import run_harness


def _run_passes(dbn, provider, *, max_passes=80, fast_forward=True):
    from modules.platform_events import consumer

    waits = []

    async def go(d):
        orig, budget = consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR
        consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = provider, 10**9
        try:
            import asyncio
            for _ in range(max_passes):
                if fast_forward:  # skip the real backoff wait, but first record that one was set
                    async for row in d.events_outbox.find({"due_at": {"$exists": True}}, {"due_at": 1}):
                        rec = await d.events_receipts.find_one({"event_id": row["_id"]}, {"updated_at": 1})
                        waits.append(round((row["due_at"] - rec["updated_at"]).total_seconds()))
                    await d.events_outbox.update_many({"due_at": {"$exists": True}}, {"$set": {"due_at": t14b.now()}})
                    await d.events_receipts.update_many({"status": "retry"}, {"$set": {"next_at": t14b.now()}})
                if not await consumer.has_todo(d):
                    if not await d.events_outbox.find_one({"todo": consumer.CONSUMER}):
                        return
                    await asyncio.sleep(0.5)
                    continue
                await consumer.consume_once(d, "tscheck-consumer", limit=1000)
        finally:
            consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = orig, budget
    run_harness(dbn, go)
    return waits


def test_semantic_poison_dead_letters_first_attempt_zero_calls():
    dbn = t14b.harness_name()
    calls = []

    async def provider(to, subject, html):
        calls.append(1)
    try:
        d = t14b.mdb(dbn)
        [acc] = t14b.make_accounts(d, 1)
        from modules.platform_events.producer import event_id
        rows = {"unknown_type": {"type": "identity.tscheck_bogus", "entity_id": acc, "rev": 1},
                "bad_shape": {"type": "identity.account_locked", "entity_id": acc, "rev": "7"},
                "missing_entity": {"type": "identity.account_locked", "entity_id": t14b.acc_id(), "rev": 1}}
        ids = {}
        for reason, r in rows.items():
            ids[reason] = event_id()
            d.events_outbox.insert_one({"_id": ids[reason], "at": t14b.now(), "todo": ["security_notice"], **r})
        _run_passes(dbn, provider)
        got = {e["event_id"]: e for e in d.events_dlq.find()}
        for reason, eid in ids.items():
            e = got[eid]
            assert e["reason"] == reason and e["attempts"] == 0 and e["state"] == "open", e
            assert set(e) <= t14b.DLQ_KEYS, set(e) - t14b.DLQ_KEYS
            assert "@" not in repr(e)
            rec = d.events_receipts.find_one({"event_id": eid})
            assert rec["status"] == "dead" and rec["attempt"] == 0, rec
        assert calls == [], len(calls)
        assert d.events_outbox.count_documents({"todo": {"$exists": True}}) == 0
        print("JRN-18", {r: got[e]["reason"] for r, e in ids.items()}, "provider_calls", len(calls))
    finally:
        t14b.drop(dbn)


def test_transient_failure_backs_off_and_dead_letters_after_5_real_calls():
    dbn = t14b.harness_name()
    calls = []

    async def provider(to, subject, html):
        calls.append(1)
        raise httpx.ConnectError("tscheck: connection never opened")  # proof nothing was sent -> retry
    try:
        d = t14b.mdb(dbn)
        [acc] = t14b.make_accounts(d, 1)
        [eid] = t14b.missed_rows(d, [acc], at=t14b.now())
        d.events_outbox.update_one({"_id": eid}, {"$set": {"todo": ["security_notice"]}})
        waits = _run_passes(dbn, provider, max_passes=200)
        e = d.events_dlq.find_one({"event_id": eid})
        assert e and e["reason"] == "retries_exhausted", e
        assert len(calls) == 5 and e["attempts"] == 5, (len(calls), e and e["attempts"])
        assert set(e) <= t14b.DLQ_KEYS and "@" not in repr(e)
        real_waits = [w for w in waits if w != 30]  # 30 s = a no-call wait (open breaker), not an attempt
        assert real_waits == [2, 4, 8, 16], waits
        print("JRN-19", {"real_calls": len(calls), "attempts": e["attempts"], "backoff_s": waits})
    finally:
        t14b.drop(dbn)
