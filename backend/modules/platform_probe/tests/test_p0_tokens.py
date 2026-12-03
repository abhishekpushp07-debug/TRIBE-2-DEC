"""P0 unit tests: token format, TTL cap, single use, limiter, transaction derivation."""
import asyncio
from datetime import datetime, timedelta, timezone

import pytest
from dotenv import dotenv_values
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import MongoClient

from modules.platform_probe import routes, tokens
from modules.platform_probe.common import LABELS, probe_db_name, utc_iso
from tests.harness.quiet_db import quiet_db
from tests.worker_db import worker_db, worker_name

ENV = dotenv_values(__import__("pathlib").Path(__file__).resolve().parents[3] / ".env")


@pytest.fixture()
def db():
    probe_db_name(worker_name("tribe_probe_unittest_"))  # REQ-30: one probe database per worker, reused
    with quiet_db(), worker_db(ENV["MONGO_URL"], prefix="tribe_probe_unittest_") as d:  # Tribe 6 REQ-2: quiet only
        yield d


def test_guard_and_labels():
    for bad in ("test_database", "tribe_probe_", "tribe_harness_x", "tribe_probe_A"):
        with pytest.raises(PermissionError):
            probe_db_name(bad)
    assert LABELS == ("Observed", "Blocked", "Unknown")
    assert utc_iso().endswith("Z") and "T" in utc_iso()


def test_token_single_use_and_expiry(db):
    async def run():
        c = AsyncIOMotorClient(ENV["MONGO_URL"])
        t = tokens.mint(db, 30)
        assert tokens.db_name_of(t) == db.name
        assert await tokens.consume(c, t) == db.name
        assert await tokens.consume(c, t) is None
        old = tokens.mint(db, 30, expires_at=datetime.now(timezone.utc) - timedelta(seconds=1))
        assert await tokens.consume(c, old) is None
        assert await tokens.consume(c, None) is None and await tokens.consume(c, "pt1.x.y") is None
        c.close()

    asyncio.run(run())
    with pytest.raises(ValueError):
        tokens.mint(db, 301)
    with pytest.raises(PermissionError):
        with MongoClient(ENV["MONGO_URL"]) as mc:
            tokens.mint(mc["test_database"], 30)


def test_limiter_per_client_and_global():
    lim = routes.Limiter(per_key=3, total=5)
    assert [lim.allow("a") for _ in range(4)] == [True, True, True, False]
    assert [lim.allow(k) for k in ("b", "c", "d")] == [True, True, False]


def test_derived_transactions():
    assert routes.derived_transactions("standalone", "7.0.48") is False
    assert routes.derived_transactions("replica_set", "4.0.0") is True
    assert routes.derived_transactions("replica_set", "3.6.8") is False
    assert routes.derived_transactions("sharded", "4.0.9") is False
    assert routes.derived_transactions("sharded", "4.2.1") is True
