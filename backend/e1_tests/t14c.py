"""Tribe 14 batch C helpers (alarms, DLQ ops, status counts, scoped pause). Throwaway harness DBs, fake provider."""
import uuid

import t14b
from t14b import ops_rc, mdb, harness_name, drop, run_harness, now  # noqa: F401

OP = ["--operator", "tscheck-sdet", "--reason", "operator_test"]


async def lock_accounts(d, n):
    from modules.identity import accounts, security
    ids = []
    for _ in range(n):
        e = f"delivered+tscheck-t14c-{uuid.uuid4().hex[:8]}@resend.dev"
        acc, _ = await accounts.resolve_or_create(d, "email_otp", e, e, True)
        await security.lock(d, acc.id, "compromised", "tscheck-sdet")
        ids.append(acc.id)
    return ids


async def relay_all(d):
    from modules.platform_events import relay
    fence = await relay.acquire(d, "tscheck-relay", 5)
    return await relay.relay_once(d, fence)


class Provider:
    """Fake provider: counts calls; `fail=True` raises RuntimeError (a refused call that counts as an attempt)."""
    def __init__(self, fail=False):
        self.calls, self.fail = 0, fail

    async def send(self, to, subject, html):
        self.calls += 1
        if self.fail:
            raise RuntimeError("tscheck refused")


async def consume(d, prov, hooks=None):
    from modules.integrations import state as integ_state
    from modules.platform_events import consumer
    from modules.integrations import client as integ_client
    integ_state.reset()  # no circuit carried over between passes
    integ_client.reset()
    orig, budget = consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR
    consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = prov.send, 10**9
    try:
        # no "-" before the hex, so an all-digit draw never reads as a standalone code in ops output
        return await consumer.consume_once(d, f"tscheck-c{uuid.uuid4().hex[:6]}", hooks=hooks)
    finally:
        consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = orig, budget


async def drive_to_dead(d, prov, passes=12):
    """Retry passes with next_at forced due, until every receipt is dead (or passes run out)."""
    for _ in range(passes):
        await d.events_receipts.update_many({"status": "retry"}, {"$set": {"next_at": now()}})
        await d.events_outbox.update_many({"due_at": {"$exists": True}}, {"$set": {"due_at": now()}})
        await consume(d, prov)
        if await d.events_receipts.count_documents({"status": {"$ne": "dead"}}) == 0:
            break
