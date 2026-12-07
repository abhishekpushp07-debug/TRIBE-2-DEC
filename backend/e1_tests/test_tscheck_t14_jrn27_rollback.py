"""T14 JRN-27: rollback safety. Current code builds a harness DB with a restriction (one open outbox row, one pending
row not yet relayed) and a discarded dead letter; then the T13-C1 relay/consumer (git archive 73cf6b2) runs on it.
The restricted and discarded items are not sent, the watermarks stay in place; a control row is still sent."""
import json
import os
import subprocess
import tempfile
import time

import t14c
from t13 import CWD, PY

from modules.platform_evidence.history import HISTORY_BASE

OLD = HISTORY_BASE  # D-105: the T13-C1 build 73cf6b2 is history only
OLD_RUN = r"""
import asyncio, json, sys
sys.path.insert(0, '.')
from motor.motor_asyncio import AsyncIOMotorClient
from modules.platform_events import consumer, relay
sent = []
async def fake(to, subject, html):
    sent.append(to)
consumer.PROVIDER['send'] = fake
consumer.PREVIEW_SENDS_PER_HOUR = 10**9
async def go():
    d = AsyncIOMotorClient(sys.argv[1], tz_aware=True)[sys.argv[2]]
    fence = await relay.acquire(d, 'tscheck-old-relay', 5)
    moved = await relay.relay_once(d, fence)
    outs = [await consumer.consume_once(d, 'tscheck-old-c%d' % i) for i in range(3)]
    print(json.dumps({'moved': moved, 'outs': outs, 'sent': sent}, default=str))
asyncio.run(go())
"""


def test_old_build_respects_restriction_and_discard():
    dbn = t14c.harness_name()
    d = t14c.mdb(dbn)
    tmp = tempfile.mkdtemp(prefix="tscheck-t13c1-")
    try:
        # --- current build: dead-letter C and discard it; A open in the outbox, B still pending; D the control
        bad = t14c.Provider(fail=True)

        async def dead(md):
            c = (await t14c.lock_accounts(md, 1))[0]
            await t14c.relay_all(md)
            await t14c.drive_to_dead(md, bad)
            return c
        c = t14c.run_harness(dbn, dead)
        entry = d.events_dlq.find_one({"entity_id": c})
        assert entry and entry["state"] == "open", entry
        rc, out, err = t14c.ops_rc("dlq", "discard", entry["_id"], *t14c.OP, "--db", dbn)
        assert rc == 0 and d.events_dlq.find_one({"_id": entry["_id"]})["state"] == "discarded", (out, err)

        async def stage(md):
            a = (await t14c.lock_accounts(md, 1))[0]
            await t14c.relay_all(md)             # A: open in the outbox
            b, ctl = await t14c.lock_accounts(md, 2)  # B and D: pending on the owner (not relayed)
            return a, b, ctl
        a, b, ctl = t14c.run_harness(dbn, stage)
        assert d.events_outbox.count_documents({"entity_id": a, "todo": "security_notice"}) == 1
        assert d.events_outbox.count_documents({"entity_id": b}) == 0
        for e in (a, b):
            rc, out, err = t14c.ops_rc("restrict", "--entity", e, *t14c.OP, "--db", dbn)
            assert rc == 0, (out, err)
        marks = {m["_id"]: m["watermark"] for m in d.events_restrictions.find({}, {"watermark": 1})}
        assert set(marks) >= {a, b}
        emails = {x["_id"]: x["email"] for x in d.identity_accounts.find({"_id": {"$in": [a, b, c, ctl]}},
                                                                          {"email": 1})}

        time.sleep(6)  # the current build's relay lease (5 s TTL) runs out, as at a real rollback restart
        # --- roll back: the T13-C1 relay/consumer on the same data
        arc = subprocess.run(f"git -C /app archive {OLD} backend | tar -x -C {tmp}", shell=True, capture_output=True)
        assert arc.returncode == 0, arc.stderr[-300:]
        env = {**os.environ, "IDENTITY_DB_NAME": dbn}
        r = subprocess.run([PY, "-c", OLD_RUN, os.environ["MONGO_URL"], dbn], cwd=f"{tmp}/backend", env=env,
                           capture_output=True, text=True, timeout=120)
        assert r.returncode == 0, r.stderr[-500:]
        res = json.loads(r.stdout.strip().splitlines()[-1])
        sent = res["sent"]
        assert emails[ctl] in sent, ("control not sent", json.dumps(res["moved"]), d.identity_accounts.find_one({"_id": ctl}, {"pending_events": 1, "relay_fence": 1}), list(d.events_leases.find({"_id": "relay"})), res["outs"], list(d.events_outbox.find({"entity_id": ctl}, {"todo": 1, "due_at": 1, "type": 1})), d.events_receipts.find_one({"entity_id": ctl}))
        leaked = [k for k, e in (("restricted_open", a), ("restricted_pending", b), ("discarded", c))
                  if emails[e] in sent]
        assert not leaked, leaked
        after = {m["_id"]: m["watermark"] for m in d.events_restrictions.find({}, {"watermark": 1})}
        assert after == marks, "watermarks moved"
        assert d.events_dlq.find_one({"_id": entry["_id"]})["state"] == "discarded"
        print("JRN-27", {"sent": len(sent), "outs": res["outs"], "moved": res["moved"]})
    finally:
        subprocess.run(["rm", "-rf", tmp])
        t14c.drop(dbn)
