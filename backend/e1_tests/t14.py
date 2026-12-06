"""Tribe 14 batch A helpers: build a throwaway harness DB with locked accounts whose notices were delivered via a
fake provider, and run `ops` against it. Never touches the preview DB."""
import json
import subprocess
import uuid

import t13
from t13 import PY, CWD, harness_name, run_harness, drop, ns_writes  # noqa: F401
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call


def ops_rc(*args):
    r = subprocess.run([PY, "-m", "modules.platform_events.ops", *args], cwd=CWD, capture_output=True, text=True,
                       timeout=120)
    try:
        out = json.loads(r.stdout) if r.stdout.strip() else {}
    except ValueError:
        out = {"raw": r.stdout[-300:]}
    return r.returncode, out, r.stderr[-300:]


def build(dbn, n=3):
    """n locked accounts; lock events relayed and consumed with a fake send. Returns [(account_id, event_id)]."""
    from modules.identity import accounts, security
    from modules.platform_events import consumer, relay

    sends = []

    async def fake(to, subject, html):
        sends.append(to)

    async def go(d):
        orig, budget = consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR
        consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = fake, 10**9
        try:
            ids = []
            for _ in range(n):
                e = f"delivered+tscheck-t14-{uuid.uuid4().hex[:8]}@resend.dev"
                acc, _ = await accounts.resolve_or_create(d, "email_otp", e, e, True)
                await security.lock(d, acc.id, "compromised", "tscheck-sdet")
                ids.append(acc.id)
            fence = await relay.acquire(d, "tscheck-relay", 5)
            await relay.relay_once(d, fence)
            for _ in range(3):
                await consumer.consume_once(d, "tscheck-consumer")
            out = []
            for a in ids:
                ev = await d.events_outbox.find_one({"entity_id": a, "type": "identity.account_locked"})
                out.append((a, ev["_id"]))
            return out
        finally:
            consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = orig, budget
    rows = run_harness(dbn, go)
    return rows, sends


def mdb(dbn):
    assert dbn.startswith("tribe_harness_tscheck_")
    return shared_client(True)[dbn]


def sink_lines(path):
    try:
        return [ln for ln in open(path).read().splitlines() if ln.strip()]
    except FileNotFoundError:
        return []
