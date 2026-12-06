"""T14 P1 tester probes (isolated test DB via the `ident` fixture). Code-review hypotheses:
1. The shed wait in replay.apply has no lease heartbeat: a live backlog longer than the replay lease TTL makes the
   row's handle() run under a dead lease -> 'stale', the checkpoint still moves, and the row is never applied.
2. restrict() does not refuse an '@' in --entity, so an address can be stored as an _id in events_restrictions.
"""
import asyncio
import sys
from pathlib import Path

BACKEND = Path("/app/backend")
sys.path.insert(0, str(BACKEND))
from modules.identity.tests.support import H, app, code_from, ident, worker_db_name  # noqa: E402,F401
from modules.platform_events import consumer, replay, restrictions  # noqa: E402
from tests.test_t13_p2_consumer import Fake, arun, make  # noqa: E402
from tests.test_t14_p1_replay import C, inspect, missed, plan  # noqa: E402


# ---- 1. shed wait longer than the replay lease TTL
def test_probe_shed_longer_than_lease_ttl_loses_row(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)
    monkeypatch.setattr(replay, "LEASE_TTL_S", 1.0)
    a = make(db, 3)
    missed(db, a[:2])                 # the replay's work
    live = missed(db, a[2:], todo=True)  # an open live row: replay must shed
    run = plan()
    inspect(run["_id"])

    async def go(d):
        t = asyncio.create_task(replay.apply(d, run["_id"], "tests", "operator_test", "t", rate=10_000))
        await asyncio.sleep(2.5)       # live backlog outlasts the 1 s replay lease
        await d.events_outbox.update_one({"_id": live[0]}, {"$unset": {"todo": 1}})
        try:
            return await t
        except replay.Refused as e:
            return {"refused": e.code}
    out = arun(go)
    doc = db[replay.RUNS].find_one({"_id": run["_id"]}, {"rows": 0})
    print("PROBE1 out", out, "doc", doc["state"], doc["checkpoint"], doc["results"], "sent", len(fake.sent))
    assert len(fake.sent) == 2, f"rows lost during shed: out={out} results={doc['results']}"


# ---- 2. '@' in the entity id of a restriction
def test_probe_restrict_entity_with_at_sign_is_refused(ident):
    db, _, _ = ident
    try:
        restrictions.restrict(db, "TEST_person@example.com", "operator_test", "tests")
    except SystemExit:
        return
    n = db[restrictions.RESTRICTIONS].count_documents({"_id": {"$regex": "@"}})
    db[restrictions.RESTRICTIONS].delete_one({"_id": "TEST_person@example.com"})
    assert n == 0, "an '@' entity id was stored in events_restrictions"
