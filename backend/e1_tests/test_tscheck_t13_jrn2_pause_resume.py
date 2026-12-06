"""T13 JRN-2: with workers paused (ops CLI), 50 security events stay pending; after resume, all 50 land once."""
import asyncio
import json
import os
import time

from motor.motor_asyncio import AsyncIOMotorClient

import devhelp as dh
import t13
from modules.identity import accounts, security


def test_paused_50_events_stay_pending_then_all_delivered_once():
    d = t13.db()
    try:  # D-49 rule: a test that pauses the shared preview workers resumes them in `finally`, whatever fails
        out = t13.pause("all")
        assert json.loads(out)["changed"] == [{"kind": "relay", "paused": True},
                                             {"kind": "security_notice", "paused": True},
                                             {"kind": "replay", "paused": True},
                                             {"kind": "security_state", "paused": True},
                                             {"kind": "storage_sweeper", "paused": True}, {"kind": "erasure", "paused": True},
                                             {"kind": "safety_triage", "paused": True}, {"kind": "safety_actions", "paused": True}, {"kind": "safety_deadlines", "paused": True}, {"kind": "revocation_fanout", "paused": True}]  # T14: + replay; T15 P5; T16 P3; T19 P2
        st = json.loads(t13.ops("status"))
        assert st["paused"] == {"relay": True, "security_notice": True, "replay": True, "security_state": True,
                               "storage_sweeper": True, "erasure": True, "safety_triage": True, "safety_actions": True, "safety_deadlines": True, "revocation_fanout": True}  # T16 P3; T18 P3b-1; T19 P2
        accs = [a for a, _ in dh.make_accounts("t13-jrn2-", 25)]

        async def fire():
            c = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)
            m = c[accounts.db_name()]
            await asyncio.gather(*[security.lock(m, a, "compromised", "tscheck-sdet") for a in accs])
            await asyncio.gather(*[security.unlock(m, a, 1, "tscheck-sdet") for a in accs])
            c.close()
        asyncio.run(fire())
        ids = [e["event_id"] for a in d.identity_accounts.find({"_id": {"$in": accs}}, {"pending_events": 1})
               for e in a.get("pending_events", [])]
        assert len(ids) == 50 and len(set(ids)) == 50, len(ids)
        time.sleep(6)  # several worker intervals while paused
        still = sum(len(a.get("pending_events", [])) for a in d.identity_accounts.find({"_id": {"$in": accs}}))
        assert still == 50, f"paused workers moved events: pending {still}"
        assert d.events_outbox.count_documents({"_id": {"$in": ids}}) == 0
        print("paused: 50 pending, 0 in outbox")
    finally:
        t13.resume("all")
    got = t13.wait_for(lambda: d.events_outbox.count_documents({"_id": {"$in": ids}}) == 50, timeout=60)
    n = d.events_outbox.count_documents({"_id": {"$in": ids}})
    left = sum(len(a.get("pending_events", [])) for a in d.identity_accounts.find({"_id": {"$in": accs}}))
    assert got and n == 50 and left == 0, (n, left)
    print("resumed: outbox", n, "lost", 50 - n, "pending left", left)
    dh.delete_accounts(accs)
