"""T13 JRN-5: the consumer is kill -9'd after the provider call but before the receipt, then replays -> no second
provider call; receipt failed/outcome_unknown (or applied when the crash came after the receipt); attempt counts
real calls only. Throwaway harness DB, fake provider (consumer CLI --fake-provider)."""
import json
import os
import subprocess
import tempfile
import time
import uuid

import t13
from modules.identity import accounts, security
from modules.platform_events import relay
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call


def seed(dbn, n):
    async def go(d):
        out = []
        for _ in range(n):
            email = f"delivered+tscheck-t13-jrn5-{uuid.uuid4().hex[:8]}@resend.dev"
            acc, _ = await accounts.resolve_or_create(d, "email_otp", email, email, True)
            await security.lock(d, acc.id, "compromised", "tscheck-sdet")
            out.append(acc.id)
        fence = await relay.acquire(d, "tscheck-relay", 5)
        await relay.relay_once(d, fence)
        await relay.release(d, "tscheck-relay", fence)
        return out
    return t13.run_harness(dbn, go)


def consume(dbn, sink, holder, crash=None):
    args = [t13.PY, "-m", "modules.platform_events.consumer", "--db", dbn, "--holder", holder,
            "--fake-provider", sink, "--claim-ttl", "1"]
    if crash:
        args += ["--crash-at", crash]
    r = subprocess.run(args, cwd=t13.CWD, capture_output=True, text=True, timeout=60)
    return r.returncode, r.stdout.strip().splitlines()[-1:] or [r.stderr[-300:]]


def test_crash_after_send_before_receipt_never_resends():
    dbn = t13.harness_name()
    sink = tempfile.mktemp(prefix="tscheck-jrn5-", suffix=".jsonl")
    m = shared_client(True)[dbn]
    try:
        seed(dbn, 1)
        ev = m.events_outbox.find_one({"type": "identity.account_locked"})
        rid = f"security_notice:{ev['_id']}"
        rc, out = consume(dbn, sink, "tscheck-crash-sent", crash="sent")  # provider called, receipt not yet written
        assert rc == -9, (rc, out)
        rec = m.events_receipts.find_one({"_id": rid})
        assert rec["status"] == "sending", rec["status"]
        assert len(open(sink).read().splitlines()) == 1
        time.sleep(1.3)  # the killed attempt's 1 s lease runs out
        rc2, out2 = consume(dbn, sink, "tscheck-replay")
        rc3, out3 = consume(dbn, sink, "tscheck-replay2")
        assert rc2 == 0 and rc3 == 0, (out2, out3)
        sends = open(sink).read().splitlines()
        rec = m.events_receipts.find_one({"_id": rid})
        assert len(sends) == 1, f"second provider call: {sends}"
        assert (rec["status"], rec["reason"], rec["attempt"]) == ("failed", "outcome_unknown", 1), rec
        assert "todo" not in m.events_outbox.find_one({"_id": ev["_id"]})
        assert m.events_staged.count_documents({}) == 0
        print("crash@sent replay", out2, out3, "| receipt", rec["status"], rec["reason"], "attempt", rec["attempt"],
              "| provider calls", len(sends))

        # crash after the receipt was recorded but before leaving todo -> replay keeps applied, no call
        seed(dbn, 1)
        ev2 = m.events_outbox.find_one({"type": "identity.account_locked", "todo": "security_notice"})
        rid2 = f"security_notice:{ev2['_id']}"
        time.sleep(1.1)
        rc4, _ = consume(dbn, sink, "tscheck-crash-applied", crash="applied")
        assert rc4 == -9
        time.sleep(1.3)
        rc5, out5 = consume(dbn, sink, "tscheck-replay3")
        rec2 = m.events_receipts.find_one({"_id": rid2})
        sends = open(sink).read().splitlines()
        assert len(sends) == 2 and [json.loads(s)["receipt"] for s in sends].count(rid2) == 1, sends
        assert (rec2["status"], rec2["attempt"]) == ("applied", 1), rec2
        assert "todo" not in m.events_outbox.find_one({"_id": ev2["_id"]})
        print("crash@applied replay", out5, "| receipt", rec2["status"], "attempt", rec2["attempt"])
    finally:
        t13.drop(dbn)
        if os.path.exists(sink):
            os.remove(sink)
