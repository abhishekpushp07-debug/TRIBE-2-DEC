"""The in-process relay worker (Tribe 13 P1; REQ-2, REQ-3; D-44). Started once from `server.py`.

It runs only while the signed flag `platform.events_workers` is on for this environment (on in preview, off in
production until approval), and only as the lease holder, so one relay moves events at a time. It never runs inside
a request: a slow or failed pass delays delivery, never a user's answer. Errors are logged by type only (Q-6).
After each relay pass it runs one security-notice consumer pass (P2). While nothing is pending and nothing is
to do, it only reads, so an idle worker never writes.
"""
from __future__ import annotations

import asyncio
import logging
import os
import socket
import time
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorClient

from modules.platform_flags import store
from modules.platform_flags.evaluate import Context, evaluate
from modules.platform_flags.guard import environment
from modules.platform_flags.registry import MIN_APP_VERSION

from . import consumer, relay

KEY = "platform.events_workers"
INTERVAL_S, FLAG_EVERY_S, LEASE_TTL_S, ERROR_PAUSE_S = 0.5, 5.0, 10.0, 2.0
log = logging.getLogger("platform_events")


async def workers_on() -> bool:
    try:  # unavailable flags mean off
        ctx = Context(environment=environment(), campus=None, app_version=MIN_APP_VERSION, account=None)
        return evaluate(KEY, ctx, await store.snapshot(), datetime.now(timezone.utc))
    except Exception:  # noqa: BLE001
        return False


async def run_forever() -> None:
    client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=2)
    d = client[os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]]  # where the owners write
    holder, on, checked = f"{socket.gethostname()}:{os.getpid()}", False, 0.0
    try:
        while True:
            try:
                if time.monotonic() - checked >= FLAG_EVERY_S:
                    on, checked = await workers_on(), time.monotonic()
                if on and await relay.has_pending(d) and (fence := await relay.acquire(d, holder, LEASE_TTL_S)) is not None:
                    stats = await relay.relay_once(d, fence)
                    if stats["moved"] or stats["duplicates"] or stats["stale_claim"] or stats["stale_clear"]:
                        log.info("events relay: %s", stats)
                if on and await consumer.has_todo(d):  # P2: per-receipt claims make a second process safe
                    log.info("events consumer: %s", await consumer.consume_once(d, holder))
                await asyncio.sleep(INTERVAL_S)
            except asyncio.CancelledError:
                raise
            except Exception as e:  # noqa: BLE001 - delivery waits; it never fails a request
                log.warning("events relay paused: %s", type(e).__name__)
                await asyncio.sleep(ERROR_PAUSE_S)
    finally:
        client.close()
