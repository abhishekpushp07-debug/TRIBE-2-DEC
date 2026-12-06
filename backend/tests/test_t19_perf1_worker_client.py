"""T19 PERF-1 (D-84): the events worker's own client is PyMongo's native async client, at its D-50 pool size.

Motor ran every operation on a thread pool and handed the result back to the event loop; under the Q-3 surge that
hand-off held the worker at about one core (the GIL) and set the notice lag. The pool size and its shares are
unchanged (D-50: 40 = 4 spare, 12 relay, 24 consume). The worker's alarm read (`dlq.check`) works on both clients."""
import asyncio
import sys
from datetime import datetime, timezone
from pathlib import Path

import pytest
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import AsyncMongoClient

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from modules.identity.tests.support import ENV, ident  # noqa: E402,F401
from modules.platform_events import dlq, worker  # noqa: E402


class _Built(Exception):
    pass


def test_worker_builds_a_native_async_client_at_its_d50_pool(monkeypatch):
    monkeypatch.delenv(worker.POOL_ENV, raising=False)
    assert worker.pool_plan() == (40, 12, 24)  # D-50: 4 spare, 12 relay, 24 consume
    seen = {}

    def build(url, **kw):
        seen.update(kw)
        raise _Built

    monkeypatch.setattr(worker, "AsyncMongoClient", build)
    with pytest.raises(_Built):
        asyncio.run(worker.run_forever())
    assert seen == {"tz_aware": True, "maxPoolSize": 40}
    assert worker.AsyncMongoClient is build and AsyncMongoClient.__module__.startswith("pymongo")


def test_the_alarm_read_works_on_both_clients(ident):
    db, _, _ = ident
    at = datetime(2026, 1, 1, tzinfo=timezone.utc)
    db.identity_accounts.insert_one({"_id": "acc_perf1", "pending_events": [{"event_id": "evt_perf1", "at": at}]})

    async def go(make):
        c = make(ENV["MONGO_URL"], tz_aware=True, maxPoolSize=2)
        try:
            return await dlq.check(c[db.name])
        finally:
            r = c.close()
            if asyncio.iscoroutine(r):
                await r

    for make in (AsyncMongoClient, AsyncIOMotorClient):
        out = asyncio.run(go(make))
        assert out["pending_age"] is True and out["pending_oldest_s"] > 0 and out["dlq_oldest_s"] is None, make
