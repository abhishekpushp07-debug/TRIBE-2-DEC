"""The in-process relay worker (Tribe 13 P1; REQ-2, REQ-3; D-44). Started once from `server.py`.

It runs only while the signed flag `platform.events_workers` is on for this environment (on in preview, off in
production until approval), and only as the lease holder, so one relay moves events at a time. It never runs inside
a request: a slow or failed pass delays delivery, never a user's answer. Errors are logged by type only (Q-6).
After each relay pass it runs one security-notice consumer pass (P2).

P3 (CS-165):
- Both run under the general lease (`leases.py`): the one relay slot, and a `security_notice` slot this process
  keeps alive by heartbeat.
- Between items they check `_Guard`, which heartbeats and stops at a safe point when the kind is paused with
  `ops pause`, or when the lease is lost.
- While nothing is pending, nothing is to do, or the kind is paused, the worker only reads, so it writes nothing.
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

from . import consumer, leases, ops, relay

KEY = "platform.events_workers"
INTERVAL_S, FLAG_EVERY_S, LEASE_TTL_S, ERROR_PAUSE_S, PAUSE_EVERY_S = 0.5, 5.0, 10.0, 2.0, 0.5
log = logging.getLogger("platform_events")


async def workers_on() -> bool:
    try:  # unavailable flags mean off
        ctx = Context(environment=environment(), campus=None, app_version=MIN_APP_VERSION, account=None)
        return evaluate(KEY, ctx, await store.snapshot(), datetime.now(timezone.utc))
    except Exception:  # noqa: BLE001
        return False


class _Guard:
    """The safe point between items: heartbeat my lease (at most every third of its TTL) and honour a pause (read at
    most every PAUSE_EVERY_S). Returns True when the pass must stop: paused, or my lease is gone."""
    def __init__(self, d, kind: str, lease: leases.Lease):
        self.d, self.kind, self.lease, self.beat, self.read = d, kind, lease, time.monotonic(), time.monotonic()

    async def __call__(self) -> bool:
        if time.monotonic() - self.read >= PAUSE_EVERY_S:
            self.read = time.monotonic()
            if self.kind in await ops.paused(self.d):
                return True
        if time.monotonic() - self.beat >= LEASE_TTL_S / 3:
            self.beat = time.monotonic()
            return not await leases.heartbeat(self.d, self.lease, LEASE_TTL_S)
        return False


async def _notice_lease(d, held: leases.Lease | None, holder: str) -> leases.Lease | None:
    """Keep my security_notice lease alive by heartbeat; take a new grant (a higher fence) only once it is gone."""
    if held is not None and await leases.heartbeat(d, held, LEASE_TTL_S):
        return held
    return await leases.grant(d, consumer.KIND, holder, LEASE_TTL_S)


async def run_forever() -> None:
    client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=2)
    d = client[os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]]  # where the owners write
    holder, on, checked = f"{socket.gethostname()}:{os.getpid()}", False, 0.0
    notice: leases.Lease | None = None
    try:
        while True:
            try:
                if time.monotonic() - checked >= FLAG_EVERY_S:
                    on, checked = await workers_on(), time.monotonic()
                stopped = await ops.paused(d) if on else set()
                if (on and "relay" not in stopped and await relay.has_pending(d)
                        and (fence := await relay.acquire(d, holder, LEASE_TTL_S)) is not None):
                    lease = leases.Lease("relay", "relay", holder, fence)
                    stats = await relay.relay_once(d, fence, stop=_Guard(d, "relay", lease))
                    if stats["moved"] or stats["duplicates"] or stats["stale_claim"] or stats["stale_clear"]:
                        log.info("events relay: %s", stats)
                if on and consumer.KIND not in stopped and await consumer.has_todo(d):
                    notice = await _notice_lease(d, notice, holder)
                    if notice is not None:
                        log.info("events consumer: %s", await consumer.consume_once(
                            d, notice, stop=_Guard(d, consumer.KIND, notice)))
                await asyncio.sleep(INTERVAL_S)
            except asyncio.CancelledError:
                raise
            except Exception as e:  # noqa: BLE001 - delivery waits; it never fails a request
                log.warning("events relay paused: %s", type(e).__name__)
                await asyncio.sleep(ERROR_PAUSE_S)
    finally:
        client.close()
