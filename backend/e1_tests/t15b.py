"""T15 batch B helpers: v0 outbox rows, harness move+consume with the fake provider, ops CLI on a harness DB."""
import json
import subprocess
import uuid
from datetime import timedelta

import t15a
from t15a import PY, CWD, harness_name, run_harness, drop, mdb, now  # noqa: F401

T = "identity.account_locked"


def make(d, n):
    from modules.identity import accounts
    ids = ["acc_" + accounts.ulid() for _ in range(n)]
    d.identity_accounts.insert_many([{"_id": a, "primary_identity": f"email_otp:delivered+tscheck-t15b-{a[-8:].lower()}@resend.dev",
                                      "email": f"delivered+tscheck-t15b-{a[-8:].lower()}@resend.dev", "age_state": "ADULT",
                                      "policy_epoch": 0, "security_state": "ACTIVE", "security_version": 1,
                                      "identities_version": 0, "schema_v": 1} for a in ids])
    return ids


def old_rows(d, accs, v=0, todo=True, hours=2):
    """Outbox rows in the v0 shape: seq instead of rev, free-text origin."""
    from modules.platform_events import consumer
    from modules.platform_events.producer import event_id
    rows = []
    for a in accs:
        r = {"_id": event_id(), "type": T, "entity_id": a, "seq": 1, "v": v, "origin": "lock by support",
             "at": now() - timedelta(hours=hours), "source": "identity_accounts", "moved_at": now(), "fence": 1}
        if todo:
            r["todo"] = [consumer.CONSUMER]
        rows.append(r)
    d.events_outbox.insert_many(rows)
    return [r["_id"] for r in rows]


class Fake:
    def __init__(self, monkeypatch):
        from modules.platform_events import consumer
        self.sent = []
        monkeypatch.setitem(consumer.PROVIDER, "send", self.send)

    async def send(self, to, subject, html):
        from modules.platform_events import consumer
        self.sent.append({"receipt": consumer.SENDING.get(), "to": to, "subject": subject, "html": html})


async def move_and_consume(d, holder="tscheck-t15b", passes=3):
    from modules.platform_events import consumer, relay
    for _ in range(passes):
        fence = await relay.acquire(d, holder, 5)
        await relay.relay_once(d, fence, limit=1000)
        await relay.release(d, holder, fence)
        await consumer.consume_once(d, holder, limit=1000)


def cli(dbn, *args, timeout=180):
    return subprocess.run([PY, "-m", "modules.platform_events.ops", *args, "--db", dbn], cwd=CWD,
                          capture_output=True, text=True, timeout=timeout)


def plan(dbn):
    from modules.platform_events import consumer, ops, replay

    async def go(d):
        return await replay.plan(d, consumer.CONSUMER, ops._when("-1d"), ops._when("now"), "tscheck-sdet",
                                 "operator_test")
    return run_harness(dbn, go)


def inspect(dbn, run_id):
    from modules.platform_events import replay
    return run_harness(dbn, lambda d: replay.inspect(d, run_id, "tscheck-sdet"))


def uid():
    return uuid.uuid4().hex[:8]


def jload(s):
    return json.loads(s)
