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

from pymongo import AsyncMongoClient

from modules.platform_flags import store
from modules.platform_flags.evaluate import Context, evaluate
from modules.platform_flags.guard import environment
from modules.platform_flags.registry import MIN_APP_VERSION

from . import consumer, dlq, leases, ops, relay, revocation_fanout, safety_triage, security_state

KEY = "platform.events_workers"
PROJECTION_KEY = "platform.contracts_projection"  # T15 P5: the security_state consumer and its relay subscription
TRIAGE_KEY = "safety.triage"  # T19 P2 (CS-134): the safety_triage consumer and its relay subscription
REVOCATION_KEY = "trust.revocation_fanout"  # T21 P3 (CS-141): the revocation_fanout consumer and its subscription
LAG_EVERY_S = 5.0  # T21 P3 (REQ-197): how often the revocation lag alarm is checked (reads only, unless an edge)
YIELD_EVERY_S = 0.25  # T15 P5: how often a projection pass checks for waiting notices
INTERVAL_S, FLAG_EVERY_S, LEASE_TTL_S, ERROR_PAUSE_S, PAUSE_EVERY_S, ALARM_EVERY_S = 0.5, 5.0, 10.0, 2.0, 0.5, 30.0
RECONCILE_EVERY_S = 30.0  # T19 P3a-R1: the moderation-action reconciler (prepared intents older than the claim TTL)
DEADLINES_EVERY_S = 15.0  # T20 P3a-2: the deadline watcher (safety.deadlines.EVERY_S)
ERASURE_EVERY_S = 30.0  # T18 P3b-2: the erase runner's cadence (erasure is due days ahead; a pass is a few reads)
log = logging.getLogger("platform_events")


async def workers_on() -> bool:
    try:  # unavailable flags mean off
        ctx = Context(environment=environment(), campus=None, app_version=MIN_APP_VERSION, account=None)
        return evaluate(KEY, ctx, await store.snapshot(), datetime.now(timezone.utc))
    except Exception:  # noqa: BLE001
        return False


async def projection_on(key: str = PROJECTION_KEY) -> bool:
    try:  # unavailable flags mean off
        ctx = Context(environment=environment(), campus=None, app_version=MIN_APP_VERSION, account=None)
        return evaluate(key, ctx, await store.snapshot(), datetime.now(timezone.utc))
    except Exception:  # noqa: BLE001
        return False


POOL_ENV, POOL_DEFAULT, POOL_MIN, POOL_MAX, POOL_HEADROOM = "EVENTS_WORKER_POOL", 40, 4, 48, 4


def pool_plan() -> tuple[int, int, int]:
    """T14 P3: the worker's own Mongo connection budget, bounded and configurable (docs/events/connection-budget.md).
    `EVENTS_WORKER_POOL` (default 40) is clamped to 4..48. Four connections are headroom for the flag, pause, lease
    and alarm reads; of the rest, a third relays entities side by side and two thirds consume them."""
    raw = os.environ.get(POOL_ENV, "").strip()
    try:
        n = int(raw) if raw else POOL_DEFAULT
    except ValueError:
        log.warning("events worker pool: %s is not a number; using %d", POOL_ENV, POOL_DEFAULT)
        n = POOL_DEFAULT
    if not POOL_MIN <= n <= POOL_MAX:
        log.warning("events worker pool: %s=%d is outside %d..%d; clamped", POOL_ENV, n, POOL_MIN, POOL_MAX)
        n = max(POOL_MIN, min(POOL_MAX, n))
    work = max(2, n - POOL_HEADROOM)
    relay_n = max(1, work // 3)
    return n, relay_n, max(1, work - relay_n)


PASS_LIMIT = 1000  # T14 Q-3: items per relay or consumer pass under a backlog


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
    """T14 P2: the relay and the consumer run as two loops side by side (a long consumer pass never holds up the
    relay, Q-3); the flag, alarm and pause reads stay as before, and an idle loop makes no writes."""
    pool, relay_n, consumer_n = pool_plan()  # T14 P3: a bounded pool of its own, apart from the request pools
    # T19 PERF-1 (D-84): PyMongo's native async client. Motor ran every operation on a thread pool and handed the
    # result back to the loop; under a surge that hand-off held the worker at one core (the GIL) and set the Q-3 lag.
    # Same pool size and shares (D-50); the code it runs is unchanged.
    client = AsyncMongoClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=pool)
    d = client[os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]]  # where the owners write
    holder = f"{socket.gethostname()}:{os.getpid()}"
    state = {"on": False, "proj": False, "triage": False, "checked": 0.0, "alarmed": 0.0, "notice": None, "yield_read": 0.0,
             "notices": False, "erased": 0.0, "reconciled": 0.0, "revoke": False, "lagged": 0.0}
    episodes = dlq.Episodes(log)  # T14 REQ-24: read-only checks; one warning per episode

    async def relay_step() -> bool:
        if time.monotonic() - state["checked"] >= FLAG_EVERY_S:
            state["on"], state["checked"] = await workers_on(), time.monotonic()
            state["proj"] = state["on"] and await projection_on()
            if state["proj"]:  # the relay subscribes the projection consumer only while its flag is on
                relay.OPTIONAL_ON.add(security_state.CONSUMER)
            else:
                relay.OPTIONAL_ON.discard(security_state.CONSUMER)
            state["triage"] = state["on"] and await projection_on(TRIAGE_KEY)  # T19 P2: the same pattern
            if state["triage"]:
                relay.OPTIONAL_ON.add(safety_triage.CONSUMER)
            else:
                relay.OPTIONAL_ON.discard(safety_triage.CONSUMER)
            state["revoke"] = state["on"] and await projection_on(REVOCATION_KEY)  # T21 P3: the same pattern
            if state["revoke"]:
                relay.OPTIONAL_ON.add(revocation_fanout.CONSUMER)
            else:
                relay.OPTIONAL_ON.discard(revocation_fanout.CONSUMER)
        if time.monotonic() - state["alarmed"] >= ALARM_EVERY_S:  # also while the flag is off: the D-45 gate
            state["alarmed"] = time.monotonic()
            episodes.observe(await dlq.check(d))
        if not state["on"] or "relay" in await ops.paused(d) or not await relay.has_pending(d):
            return False
        fence = await relay.acquire(d, holder, LEASE_TTL_S)
        if fence is None:
            return False
        stats = await relay.relay_once(d, fence, limit=PASS_LIMIT, concurrency=relay_n,
                                       stop=_Guard(d, "relay", leases.Lease("relay", "relay", holder, fence)))
        if stats["moved"] or stats["duplicates"] or stats["stale_claim"] or stats["stale_clear"] or stats.get(
                "contract_violation"):
            log.info("events relay: %s", stats)
        return stats["moved"] > 0  # work was there: look again at once (Q-3); an idle loop keeps its wait

    async def consumer_step() -> bool:
        if (not state["on"] or consumer.KIND in await ops.paused(d)
                or (await consumer.scope_state(d)).get("paused") or not await consumer.has_todo(d)):
            return False
        state["notice"] = await _notice_lease(d, state["notice"], holder)
        if state["notice"] is None:
            return False
        cs = await consumer.consume_once(d, state["notice"], limit=PASS_LIMIT, concurrency=consumer_n,
                                         stop=_Guard(d, consumer.KIND, state["notice"]))
        log.info("events consumer: %s", cs)
        return any(cs.get(k) for k in ("applied", "skipped", "failed", "dead_lettered", "retry"))

    async def notices_waiting() -> bool:  # read at most every YIELD_EVERY_S
        if time.monotonic() - state["yield_read"] >= YIELD_EVERY_S:
            state["yield_read"], state["notices"] = time.monotonic(), await consumer.has_todo(d)
        return state["notices"]

    async def projection_step() -> bool:
        """T15 P5: a third loop, at lower priority. The read model is eventually consistent; the security notices
        are not, so the projection runs only while no notice is waiting, and yields between rows as soon as one is
        (T14 Q-3 holds). It shares the consumer share of the pool in time, not side by side. Idle, it only reads."""
        if (not state["on"] or not state["proj"] or await security_state.paused(d)
                or not await security_state.has_todo(d)):
            return False
        state["yield_read"] = 0.0
        if await notices_waiting():
            return False
        ps = await security_state.consume_once(d, holder, limit=PASS_LIMIT, ttl=LEASE_TTL_S,
                                               concurrency=max(1, min(security_state.ENTITY_CONCURRENCY, consumer_n)),
                                               stop=notices_waiting)
        log.info("events projection: %s", ps)
        return any(ps.get(k) for k in ("applied", "skipped", "dead_lettered"))

    async def triage_step() -> bool:
        """T19 P2 (CS-134): the safety_triage consumer, the same shape as the projection: below the security notices
        (it yields between rows while one waits), only while `safety.triage` is on and it is not paused. Idle, it
        only reads."""
        if (not state["on"] or not state["triage"] or await safety_triage.paused(d)
                or not await safety_triage.has_todo(d)):
            return False
        state["yield_read"] = 0.0
        if await notices_waiting():
            return False
        ts = await safety_triage.consume_once(d, holder, limit=PASS_LIMIT, ttl=LEASE_TTL_S,
                                              concurrency=max(1, min(safety_triage.ENTITY_CONCURRENCY, consumer_n)),
                                              stop=notices_waiting)
        log.info("events triage: %s", ts)
        return any(ts.get(k) for k in ("applied", "skipped", "dead_lettered"))

    async def fanout_step() -> bool:
        """T21 P3 (CS-141): the revocation_fanout consumer, the triage shape: below the security notices, only while
        `trust.revocation_fanout` is on and it is not paused. Idle, it only reads."""
        if (not state["on"] or not state.get("revoke") or await revocation_fanout.paused(d)
                or not await revocation_fanout.has_todo(d)):
            return False
        if await notices_waiting():
            return False
        rs = await revocation_fanout.consume_once(d, holder, limit=PASS_LIMIT, ttl=LEASE_TTL_S,
                                                  concurrency=max(1, min(revocation_fanout.ENTITY_CONCURRENCY,
                                                                         consumer_n)), stop=notices_waiting)
        log.info("events revocation fanout: %s", rs)
        return any(rs.get(k) for k in ("applied", "skipped", "dead_lettered"))

    async def lag_step() -> bool:
        """T21 P3 (REQ-197): the revocation lag alarm, every LAG_EVERY_S while the flag is on, also while the
        consumer is paused or stalled (that is when it matters). It writes only when an episode starts or ends."""
        if not state["on"] or not state.get("revoke") or time.monotonic() - state.get("lagged", 0.0) < LAG_EVERY_S:
            return False
        state["lagged"] = time.monotonic()
        await revocation_fanout.watch_lag(d)
        return False

    async def erasure_step() -> bool:
        """T18 P3b-2: the erase runner, at most every ERASURE_EVERY_S while the workers flag is on. `run_pass`
        checks its own flag (`identity.erasure`) and `ops pause erasure`; idle, it only reads."""
        if not state["on"] or time.monotonic() - state["erased"] < ERASURE_EVERY_S:
            return False
        state["erased"] = time.monotonic()
        from modules.identity import erasure  # noqa: PLC0415 - identity owns the runner
        r = await erasure.run_pass(d)
        if r.get("ran"):
            log.info("erasure: %d account(s)", len(r["erased"]))
        return False

    async def reconcile_step() -> bool:
        """T19 P3a-R1 (D-77): the moderation-action reconciler, at most every RECONCILE_EVERY_S, with the triage
        gating (workers flag and `safety.triage` on); `ops pause safety_actions` stops it. Idle, it only reads."""
        if not state["on"] or not state["triage"] or time.monotonic() - state["reconciled"] < RECONCILE_EVERY_S:
            return False
        state["reconciled"] = time.monotonic()
        from modules.safety import actions  # noqa: PLC0415 - safety owns the reconciler
        r = await actions.reconcile_once(d, holder, ttl=LEASE_TTL_S)
        if r.get("completed") or r.get("aborted"):
            log.info("safety actions reconciled: %s", r)
        return False

    async def deadline_step() -> bool:
        """T20 P3a-2 (REQ-178): the L/S0 deadline watcher, every DEADLINES_EVERY_S, with the triage gating;
        `ops pause safety_deadlines` stops it. Idle (nothing outstanding), it only reads: no lease, no write."""
        if not state["on"] or not state["triage"] or time.monotonic() - state.get("watched", 0.0) < DEADLINES_EVERY_S:
            return False
        state["watched"] = time.monotonic()
        from modules.safety import deadlines  # noqa: PLC0415 - safety owns the watcher
        await deadlines.watch_once(d, holder)
        return False

    async def loop(step) -> None:
        while True:
            try:
                busy = await step()
                await asyncio.sleep(0.02 if busy else INTERVAL_S)  # a backlog drains without the idle wait
            except asyncio.CancelledError:
                raise
            except Exception as e:  # noqa: BLE001 - delivery waits; it never fails a request
                log.warning("events relay paused: %s", type(e).__name__)
                await asyncio.sleep(ERROR_PAUSE_S)
    try:
        await asyncio.gather(loop(relay_step), loop(consumer_step), loop(projection_step), loop(triage_step),
                             loop(erasure_step), loop(reconcile_step), loop(deadline_step), loop(fanout_step),
                             loop(lag_step))
    finally:
        await client.close()
