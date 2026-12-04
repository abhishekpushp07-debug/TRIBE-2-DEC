"""T13 JRN-3: kill -9 the relay between copy and clear, several times -> no duplicate/missing rows; stale relay
rejected at claim and at clear. Runs on its own throwaway test database (tribe_harness_tscheck_*)."""
import asyncio
import json
import os
import subprocess
import time
import uuid

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import MongoClient

import t13
from modules.platform_events import relay
from modules.platform_events.producer import event_id, with_event
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call

DBN = f"tribe_harness_tscheck_{uuid.uuid4().hex[:8]}"
URL = os.environ["MONGO_URL"]


async def seed(m, n, per):
    ids = []
    for i in range(n):
        aid = "acc_" + event_id()[4:]  # T15 P1: a real owner ID shape (acc_ + ULID), which the registry requires
        await m.identity_accounts.insert_one({"_id": aid, "security_version": 0})
        for _ in range(per):
            await m.identity_accounts.update_one({"_id": aid}, await with_event(
                m, {"$inc": {"security_version": 1}}, "identity.account_locked", aid, "security_version"))
        ids.append(aid)
    return ids


def run(fn):
    async def go():
        c = AsyncIOMotorClient(URL, tz_aware=True)
        try:
            return await fn(c[DBN])
        finally:
            c.close()
    return asyncio.run(go())


def kill9(point, holder, nth):
    r = subprocess.run([t13.PY, "-m", "modules.platform_events.relay", "--db", DBN, "--holder", holder, "--ttl", "0.5",
                        "--crash-at", point, "--crash-after", str(nth)], cwd=t13.CWD, capture_output=True, text=True,
                       timeout=60)
    return r.returncode


def test_kill9_between_copy_and_clear_no_dup_no_loss_and_stale_relay_rejected():
    sync = shared_client(True)
    m = sync[DBN]
    try:
        run(lambda d: seed(d, 20, 3))
        all_ids = [e["event_id"] for a in m.identity_accounts.find() for e in a["pending_events"]]
        assert len(all_ids) == 60
        kills = []
        for i, (pt, nth) in enumerate([("copied", 1), ("copied_one", 2), ("copied", 3), ("copied", 5),
                                       ("copied_one", 4)]):
            time.sleep(0.6)  # previous killed holder's lease runs out
            kills.append(kill9(pt, f"tscheck-crash-{i}", nth))
        assert kills == [-9] * 5, kills
        mid = m.events_outbox.count_documents({})
        time.sleep(0.6)
        r = subprocess.run([t13.PY, "-m", "modules.platform_events.relay", "--db", DBN, "--holder", "tscheck-clean"],
                           cwd=t13.CWD, capture_output=True, text=True, timeout=60)
        stats = json.loads(r.stdout.strip().splitlines()[-1])
        assert m.events_outbox.count_documents({}) == 60
        assert sorted(o["_id"] for o in m.events_outbox.find()) == sorted(all_ids)  # none missing, none extra
        assert m.identity_accounts.count_documents(relay.PENDING) == 0
        assert stats["duplicates"] >= 1, stats  # the crashes really landed between copy and clear
        print("kills", kills, "outbox after crashes", mid, "recovery", stats)

        time.sleep(5.5)  # the clean relay's 5 s lease runs out
        # stale at claim: A holds fence fA, lease expires, B granted higher fence -> A (past its lease check) refused
        async def at_claim(d):
            aid = (await seed(d, 1, 1))[0]
            fa = await relay.acquire(d, "tscheck-A", 0.2)
            await asyncio.sleep(0.4)
            fb = await relay.acquire(d, "tscheck-B", 5)
            sa = await relay.relay_once(d, fa, check_lease=False)
            sb = await relay.relay_once(d, fb)
            await relay.release(d, "tscheck-B", fb)
            return fa, fb, sa, sb, aid
        fa, fb, sa, sb, aid = run(at_claim)
        assert fb > fa and sa["stale_claim"] == 1 and sa["moved"] == 0 and sb["moved"] == 1, (sa, sb)

        # stale at clear: A copies, B takes over between A's copy and A's clear -> A's clear refused
        async def at_clear(d):
            await seed(d, 1, 2)
            fa = await relay.acquire(d, "tscheck-A2", 0.2)

            async def b_takes_over():
                await asyncio.sleep(0.4)
                fb = await relay.acquire(d, "tscheck-B2", 5)
                res = await relay.relay_once(d, fb)
                await relay.release(d, "tscheck-B2", fb)
                return res
            out = {}

            async def hook():
                out["b"] = await b_takes_over()
            sa = await relay.relay_once(d, fa, check_lease=False, hooks={"copied": hook})
            return sa, out["b"]
        sa2, sb2 = run(at_clear)
        assert sa2["stale_clear"] == 1 and sa2["cleared"] == 0, sa2
        assert m.identity_accounts.count_documents(relay.PENDING) == 0
        ev_total = sum(1 for _ in m.events_outbox.find())
        assert ev_total == 63, ev_total  # 60 + 1 + 2, each exactly once
        print("stale claim", sa, "stale clear A", sa2, "B", sb2)
    finally:
        sync.drop_database(DBN)  # our own throwaway test database only
        # T15-R2: not closed here; the shared client is closed at exit
