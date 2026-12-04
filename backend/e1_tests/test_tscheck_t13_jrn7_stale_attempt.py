"""T13 JRN-7: a lease runs out while the old attempt is still running and a new attempt finishes -> only the live
attempt's output is published, the stale attempt is refused by its fence, its staged output is deleted (0 stages),
no notice twice. Harness DB, fake provider."""
import asyncio
import uuid

import t13
from modules.identity import accounts, security
from modules.platform_events import consumer, leases, relay, tasks


def test_stale_attempt_refused_by_fence_and_stage_deleted():
    dbn = t13.harness_name()
    sends = []

    async def fake(to, subject, html):
        sends.append(consumer.SENDING.get())
    orig, budget = consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR
    consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = fake, 10**9
    email = f"delivered+tscheck-t13-jrn7-{uuid.uuid4().hex[:8]}@resend.dev"

    async def go(d):
        acc, _ = await accounts.resolve_or_create(d, "email_otp", email, email, True)
        await security.lock(d, acc.id, "compromised", "tscheck-sdet")
        f = await relay.acquire(d, "tscheck-relay", 5)
        await relay.relay_once(d, f)
        await relay.release(d, "tscheck-relay", f)
        ev = await d.events_outbox.find_one({"entity_id": acc.id})
        rid = f"security_notice:{ev['_id']}"
        a = await leases.grant(d, consumer.KIND, "tscheck-A", 0.3)
        seen = {}

        async def b_runs_while_a_is_stuck():
            await asyncio.sleep(0.5)  # A's lease ages out while A is still "running"
            seen["a_live"] = await leases.live(d, a.slot, a.fence)
            b = await leases.grant(d, consumer.KIND, "tscheck-B", 10)
            seen["b"] = b
            seen["b_out"] = await consumer.handle(d, ev, b)
            await leases.release(d, b)
        a_out = await consumer.handle(d, ev, a, hooks={"claimed": b_runs_while_a_is_stuck})
        # A's late result tries to publish through its staged output
        late = await tasks.publish(d, consumer.RECEIPTS, rid, a, {"status": "applied"},
                                   {"status": "failed", "reason": "tscheck-late-stale"})
        # replay passes after both
        again = await consumer.consume_once(d, "tscheck-C")
        rec = await d.events_receipts.find_one({"_id": rid})
        stages = await d.events_staged.count_documents({})
        return a, seen, a_out, late, again, rec, stages, rid
    try:
        a, seen, a_out, late, again, rec, stages, rid = t13.run_harness(dbn, go)
    finally:
        consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = orig, budget
        t13.drop(dbn)
    b = seen["b"]
    print("A", a.slot, a.fence, "->", a_out, "late publish", late, "| B", b.slot, b.fence, "->", seen["b_out"],
          "| replay", again, "| receipt", rec["status"], rec.get("reason"), "claim", rec["lease"], rec["claim"],
          "| stages", stages, "| sends", len(sends))
    assert seen["a_live"] is False
    assert seen["b_out"] == "applied"
    assert a_out == "stale" and late is False
    assert (rec["status"], rec["reason"], rec["attempt"]) == ("applied", "sent", 1)
    assert (rec["lease"], rec["claim"]) == (b.slot, b.fence)
    assert stages == 0
    assert sends == [rid]
