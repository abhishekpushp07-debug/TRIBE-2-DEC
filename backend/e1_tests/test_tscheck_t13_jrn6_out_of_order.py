"""T13 JRN-6: an out-of-order replay ('unlocked' handled before 'locked' for one account) follows
docs/events/security-notice-policy.md: the lock event behind the current security_version is skipped/superseded,
no notice contradicts the current state; method add/remove events are never superseded. Harness DB, fake provider."""
import uuid

import t13
from modules.identity import accounts, security
from modules.platform_events import consumer, leases, relay
from modules.platform_events.producer import with_event


def test_unlock_before_lock_superseded_and_methods_never_superseded():
    dbn = t13.harness_name()
    sends = []

    async def fake(to, subject, html):
        sends.append((consumer.SENDING.get(), html))
    orig, budget = consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR
    consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = fake, 10**9
    email = f"delivered+tscheck-t13-jrn6-{uuid.uuid4().hex[:8]}@resend.dev"

    async def go(d):
        acc, _ = await accounts.resolve_or_create(d, "email_otp", email, email, True)
        await security.lock(d, acc.id, "compromised", "tscheck-sdet")
        await security.unlock(d, acc.id, 1, "tscheck-sdet")
        for t in ("identity.method_added", "identity.method_added", "identity.method_removed"):
            await d.identity_accounts.update_one({"_id": acc.id}, await with_event(
                d, {"$inc": {"identities_version": 1}}, t, acc.id, "identities_version"))
        f = await relay.acquire(d, "tscheck-relay", 5)
        await relay.relay_once(d, f)
        await relay.release(d, "tscheck-relay", f)
        evs = [e async for e in d.events_outbox.find({"entity_id": acc.id})]
        lease = await leases.grant(d, consumer.KIND, "tscheck-jrn6", 30)
        order = sorted(evs, key=lambda e: -e["rev"] if e["type"] in consumer.LOCK_FAMILY else -100 - e["rev"])
        lock_first = [e for e in order if e["type"] in consumer.LOCK_FAMILY]
        assert [e["type"] for e in lock_first] == ["identity.account_unlocked", "identity.account_locked"]
        meth = [e for e in order if e["type"] not in consumer.LOCK_FAMILY]  # newest method first (reversed)
        res = {}
        for e in lock_first + meth:
            res[e["_id"]] = (e["type"], e["rev"], await consumer.handle(d, e, lease))
        await leases.release(d, lease)
        recs = {r["event_id"]: r async for r in d.events_receipts.find({})}
        accd = await d.identity_accounts.find_one({"_id": acc.id}, {"security_state": 1, "security_version": 1})
        return res, recs, accd
    try:
        res, recs, accd = t13.run_harness(dbn, go)
    finally:
        consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = orig, budget
        t13.drop(dbn)
    by_type = {}
    for eid, (typ, rev, out) in res.items():
        by_type.setdefault(typ, []).append((rev, out, recs[eid]["status"], recs[eid].get("reason")))
    print("account", accd.get("security_state"), "v", accd.get("security_version"), "| results", by_type)
    assert by_type["identity.account_unlocked"] == [(2, "applied", "applied", "sent")], by_type
    assert by_type["identity.account_locked"] == [(1, "skipped", "skipped", "superseded")], by_type
    assert all(o[2] == "applied" for o in by_type["identity.method_added"] + by_type["identity.method_removed"])
    assert len(by_type["identity.method_added"]) == 2 and len(by_type["identity.method_removed"]) == 1
    assert len(sends) == 4 and not any("was locked" in h for _, h in sends), [h[:60] for _, h in sends]
    assert str(accd.get("security_state")).lower() != "locked"
