"""The startup runner (Tribe 10 P1, REQ-23; D-39 §4). Hooked once in `server.py`.

Where there is no shell (production), the runner works on its own at app start, but only when the signed flag
`platform.schema_runner` is on for this environment. That is on in preview and off in production until the release
approval. A lease (`schema_runner_lease`) keeps a single runner active. A runner that dies loses its lease after
LEASE_TTL, and the fenced attempts keep its stale steps out of the ledger. Contraction is never automatic.
"""
from __future__ import annotations

import logging
import os
import socket
from datetime import datetime, timedelta, timezone

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import DuplicateKeyError

from modules.platform_flags import store
from modules.platform_flags.evaluate import Context, evaluate
from modules.platform_flags.guard import environment
from modules.platform_flags.registry import MIN_APP_VERSION

from . import runner

KEY = "platform.schema_runner"
LEASE, LEASE_TTL = "schema_runner_lease", timedelta(minutes=2)
log = logging.getLogger("platform_schema")


async def runner_on() -> bool:
    try:  # the server is always the current app version; unavailable flags mean off
        ctx = Context(environment=environment(), campus=None, app_version=MIN_APP_VERSION, account=None)
        return evaluate(KEY, ctx, await store.snapshot(), datetime.now(timezone.utc))
    except Exception:  # noqa: BLE001
        return False


async def acquire(d, holder: str, now: datetime | None = None) -> bool:
    now = now or datetime.now(timezone.utc)
    try:
        await d[LEASE].update_one(  # matches only an expired lease or our own; else the upsert collides
            {"_id": "runner", "$or": [{"until": {"$lt": now}}, {"holder": holder}]},
            {"$set": {"holder": holder, "until": now + LEASE_TTL, "at": now}}, upsert=True)
        return True
    except DuplicateKeyError:  # another live runner holds it
        return False


async def release(d, holder: str) -> None:
    await d[LEASE].update_one({"_id": "runner", "holder": holder}, {"$set": {"until": datetime.now(timezone.utc)}})


async def start() -> list[dict] | None:
    if not await runner_on():
        log.info("schema runner idle: %s is off here", KEY)
        return None
    client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=4)
    d, holder = client[os.environ["DB_NAME"]], f"{socket.gethostname()}:{os.getpid()}"
    try:
        if not await acquire(d, holder):
            log.info("schema runner idle: another runner holds the lease")
            return None
        try:
            out = await runner.run(d, auto=True)
            log.info("schema runner: %s", [(r["id"], r.get("state"), r.get("skipped")) for r in out])
            return out
        finally:
            await release(d, holder)
    except Exception as exc:  # noqa: BLE001 - never block or crash boot; the ledger shows what stopped
        log.error("schema runner stopped: %s", exc)
        return None
    finally:
        client.close()
