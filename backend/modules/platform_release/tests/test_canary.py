"""Tribe 6 P4 (REQ-11..13, JRN-7): cohort canary, halt rules, lease/fence and an in-process end-to-end halt."""
import asyncio
from datetime import datetime, timedelta, timezone

import pytest
from dotenv import dotenv_values
from fastapi import FastAPI
from fastapi.testclient import TestClient
from motor.motor_asyncio import AsyncIOMotorClient

from modules.platform_flags import store
from modules.platform_flags.evaluate import Context, evaluate
from modules.platform_release import canary, observe
from tests.harness.quiet_db import quiet_db
from tests.worker_db import install_small_app_clients, worker_db, worker_name

ENV = dotenv_values(__import__("pathlib").Path(__file__).resolve().parents[3] / ".env")
KEY = "platform.flag_probe"
A, B = {"x-tribe-app-version": "1.0.0", "x-tribe-campus": "CAMPUS_A"}, {"x-tribe-app-version": "1.0.0", "x-tribe-campus": "CAMPUS_B"}


@pytest.fixture()
def dbs(monkeypatch):
    name = worker_name()
    monkeypatch.setenv("FLAGS_DB_NAME", name)
    monkeypatch.setenv("MONGO_URL", ENV["MONGO_URL"])
    install_small_app_clients()
    store.reset_cache()
    observe.reset()
    with quiet_db(), worker_db(ENV["MONGO_URL"], tz_aware=True) as d:
        yield d, name
    install_small_app_clients()
    store.reset_cache()
    observe.reset()


def run(coro_fn, name):
    async def go():
        c = AsyncIOMotorClient(ENV["MONGO_URL"], tz_aware=True, maxPoolSize=4)
        try:
            return await coro_fn(c[name])
        finally:
            c.close()
    return asyncio.run(go())


def snap(sdb):
    return {"rules": list(sdb.flags_rules.find({}, {"_id": 0})), "emergency": list(sdb.flags_emergency.find({"active": True}, {"_id": 0}))}


def on(sdb, campus):
    return evaluate(KEY, Context("preview", campus, "1.0.0"), snap(sdb), datetime.now(timezone.utc))


def obs(sdb, cid, cohort, n, n5xx=0, lat=10.0, violations=0, at=None):
    sdb.release_observations.insert_one({"canary_id": cid, "cohort": cohort, "instance": "t", "at": at or datetime.now(timezone.utc),
                                         "n": n, "n5xx": n5xx, "violations": violations, "lat_ms": [lat] * n})


def test_open_enables_only_the_cohort_and_records_rules(dbs):
    sdb, _ = dbs
    cid = canary.open_canary(sdb, KEY, "campus", ["campus_a"], "op", "pilot", hours=2)
    c = sdb.release_canaries.find_one({"_id": cid})
    assert c["cohort"] == {"type": "campus", "values": ["CAMPUS_A"]} and c["state"] == "open"
    assert c["halt_rules"]["max_5xx_rate"] == 0.05 and c["opened_at"].tzinfo is not None
    assert on(sdb, "CAMPUS_A") is True and on(sdb, "CAMPUS_B") is False and on(sdb, None) is False
    assert sdb.flags_audit.count_documents({"key": KEY, "new": True, "operator": "op"}) == 1
    for bad in (dict(key="safety.reporting"), dict(key="nope.nope")):
        with pytest.raises(canary.CanaryRefused):
            canary.open_canary(sdb, bad["key"], "campus", ["CAMPUS_A"], "op", "x")
    with pytest.raises(canary.CanaryRefused, match="already open"):
        canary.open_canary(sdb, KEY, "campus", ["CAMPUS_C"], "op", "again")
    with pytest.raises(canary.CanaryRefused, match="no measured route"):
        canary.open_canary(sdb, "posts.campus_post", "campus", ["CAMPUS_A"], "op", "x")  # nothing measures it yet
    with pytest.raises(Exception):
        canary.open_canary(sdb, "platform.flag_probe_child", "campus", ["not a campus!"], "op", "x",
                           measured={"platform.flag_probe_child"})
    assert sdb.flags_rules.count_documents({"key": "platform.flag_probe_child"}) == 0  # validated before any write


def test_idle_check_writes_nothing(dbs):
    sdb, name = dbs
    assert run(lambda d: canary.check_once(d, "h1"), name) == []
    assert all(sdb[c].count_documents({}) == 0 for c in sdb.list_collection_names())  # REQ-30: reused, emptied db


@pytest.mark.parametrize("kw,expect", [
    (dict(n5xx=10), "5xx rate"), (dict(lat=3000.0), "p95"), (dict(violations=1, n=1), "denial violations"),
])
def test_each_halt_rule_turns_the_cohort_off_with_an_audit_entry(dbs, kw, expect):
    sdb, name = dbs
    cid = canary.open_canary(sdb, KEY, "campus", ["CAMPUS_A"], "op", "pilot", hours=2)
    obs(sdb, cid, "canary", kw.pop("n", 20), **kw)
    obs(sdb, cid, "control", 20)
    res = run(lambda d: canary.check_once(d, "h1"), name)
    assert res[0]["verdict"] == "halted" and expect in res[0]["reason"]
    c = sdb.release_canaries.find_one({"_id": cid})
    assert c["state"] == "halted" and c["off_rules"] == 1
    assert on(sdb, "CAMPUS_A") is False and on(sdb, "CAMPUS_B") is False
    a = sdb.flags_audit.find_one({"operator": "canary-halt"})
    assert a and a["new"] is False and a["match"] == "CAMPUS_A" and expect in a["reason"]


def test_healthy_or_small_samples_do_not_halt_and_control_faults_do_not_count(dbs):
    sdb, name = dbs
    cid = canary.open_canary(sdb, KEY, "campus", ["CAMPUS_A"], "op", "pilot", hours=2)
    obs(sdb, cid, "canary", 3, n5xx=3)                     # below min_requests
    obs(sdb, cid, "canary", 1, at=datetime.now(timezone.utc) - timedelta(minutes=5), n5xx=1)  # outside the window
    obs(sdb, cid, "control", 50, n5xx=40)                  # the rest is failing too, the canary is not worse
    assert run(lambda d: canary.check_once(d, "h1"), name)[0]["verdict"] == "healthy"
    obs(sdb, cid, "canary", 20, n5xx=0)
    assert run(lambda d: canary.check_once(d, "h1"), name)[0]["verdict"] == "healthy"
    assert on(sdb, "CAMPUS_A") is True


def test_lease_and_fence(dbs):
    sdb, name = dbs
    cid = canary.open_canary(sdb, KEY, "campus", ["CAMPUS_A"], "op", "pilot", hours=2)
    obs(sdb, cid, "canary", 20, n5xx=20)
    run(lambda d: canary.acquire(d, "h1", datetime.now(timezone.utc)), name)
    assert run(lambda d: canary.check_once(d, "h2"), name) == [{"skipped": "lease held elsewhere"}]
    sdb.release_canaries.update_one({"_id": cid}, {"$set": {"fence": 10**6}})  # a newer holder already stamped it
    assert run(lambda d: canary.check_once(d, "h1"), name)[0]["verdict"] == "lost the compare-and-set"
    assert sdb.release_canaries.find_one({"_id": cid})["state"] == "open"


def test_a_halting_canary_is_completed_on_the_next_check(dbs):
    sdb, name = dbs
    cid = canary.open_canary(sdb, KEY, "campus", ["CAMPUS_A"], "op", "pilot", hours=2)
    sdb.release_canaries.update_one({"_id": cid}, {"$set": {"state": "halting", "halt_reason": "5xx (crash before off)"}})
    assert run(lambda d: canary.check_once(d, "h1"), name)[0]["verdict"] == "halted"
    assert on(sdb, "CAMPUS_A") is False and sdb.release_canaries.find_one({"_id": cid})["state"] == "halted"


def test_end_to_end_in_process_fault_halts_and_b_was_never_on(dbs):
    from modules.platform_release.routes import router
    sdb, name = dbs
    app = FastAPI()
    app.include_router(router)
    app.router.on_startup.clear()  # the test drives checks itself
    cid = canary.open_canary(sdb, KEY, "campus", ["CAMPUS_A"], "op", "pilot", hours=2)
    with TestClient(app) as c:
        assert c.get("/api/v1/release/test/canary", headers=A).status_code == 200
        assert c.get("/api/v1/release/test/canary", headers=B).status_code == 404
        canary.set_fault(sdb, KEY, "5xx", "op")
        observe._faults["at"] = -1e9
        codes = [c.get("/api/v1/release/test/canary", headers=A).status_code for _ in range(10)]
        codes_b = [c.get("/api/v1/release/test/canary", headers=B).status_code for _ in range(10)]
        assert set(codes) == {500} and set(codes_b) == {404}

        async def flush_then_check(d):
            await observe.flush_once(d)
            return await canary.check_once(d, "h1")
        res = run(flush_then_check, name)
        assert res[0]["verdict"] == "halted" and "5xx" in res[0]["reason"]
        store.reset_cache()
        assert c.get("/api/v1/release/test/canary", headers=A).status_code == 404
    o = {d["cohort"]: d for d in sdb.release_observations.find({"canary_id": cid})}
    assert o["control"]["violations"] == 0 and o["canary"]["n5xx"] >= 10
    canary.set_fault(sdb, KEY, "off", "op")


def test_startup_registers_the_job():
    import server
    assert canary.start_jobs in server.app.router.on_startup
