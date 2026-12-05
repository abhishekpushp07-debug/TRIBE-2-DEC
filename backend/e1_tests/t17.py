"""T17 batch A helpers: synthetic accounts (devhelp), live HTTP, fixture providers for in-process policy calls."""
import asyncio
import os
import sys

import httpx

sys.path.insert(0, "/app/backend/e1_tests")
sys.path.insert(0, "/app/backend")
import devhelp  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

from modules.policy.providers import CampusMembership, Providers  # noqa: E402

API = devhelp.API
ME = f"{API}/profile/me"


def card_url(h):
    return f"{API}/profiles/{h}/card"


def dbname():
    from modules.identity import accounts
    return accounts.db_name()


def sdb():
    from shared_mongo import client
    return client(tz_aware=True)[dbname()]


def arun(fn):
    """Run fn(d) on one event loop with one motor client against the live preview DB."""
    async def go():
        c = AsyncIOMotorClient(os.environ["MONGO_URL"], maxPoolSize=4, tz_aware=True)
        try:
            return await fn(c[dbname()])
        finally:
            c.close()
    return asyncio.run(go())


def users(label, n):
    out = devhelp.make_accounts(f"t17{label}", n)
    return [(a, devhelp.auth(s[0][1])) for a, s in out]


def cleanup(ids):
    try:
        sdb().profile_records.delete_many({"_id": {"$in": list(ids)}})
    finally:
        devhelp.delete_accounts(ids)


class World:
    """Owner on CAMPUS_X, Tribe TRIBE_X, publicly eligible (fixture). Content-neutral ids."""

    def __init__(self, owner, eligible=True):
        self.owner, self.eligible = owner, eligible
        self.campus = {owner: CampusMembership("TSCHECK_CAMPUS_A", True, True)}
        self.tribe = {owner: "TSCHECK_TRIBE_T"}
        self.rel, self.lists, self.age, self.market, self.expired = {}, {}, {}, {}, set()

    def providers(self):
        w = self

        class M:
            async def campus(self, a):
                return w.campus.get(a)

            async def tribe(self, a):
                return w.tribe.get(a)

        class R:
            async def relation(self, o, v):
                return w.rel.get((o, v), "none")

            async def recipient_lists(self, o, v):
                return w.lists.get((o, v), frozenset())

        class E:
            async def public_eligible(self, a):
                return w.eligible if a == w.owner else False

            async def age(self, a):
                return w.age.get(a, "unknown")

            async def market(self, a):
                return w.market.get(a, "ok")

            async def expired(self, a):
                return a in w.expired
        return Providers(M(), R(), E())


def client():
    return httpx.Client(timeout=30)
