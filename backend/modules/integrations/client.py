"""The one outbound client wrapper (Tribe 7 P4, CS-233, REQ-9/REQ-10). Every provider call goes through `call()`:

- **Kill switch:** a provider that is not usable (kill switch off, degraded or blocked) gets no call. The caller gets
  the fallback, with outcome "disabled".
- **Circuit breaker:** after THRESHOLD consecutive failures the circuit opens. Calls get the fallback at once
  ("circuit_open") until COOLDOWN_S has passed, then one probe is let through (half-open).
- **Deadline and budget:** each attempt is bounded by min(per-call deadline, what is left of the request's aggregate
  budget). See `budget()`.
- **Retries:** only exceptions in `retry_on` are retried, at most `retries` times, with full-jitter exponential
  backoff that never sleeps past the budget. Timeouts are not retried: the deadline is the answer.
- **Single-flight:** callers with the same (provider, op, key) share one in-flight upstream call. Each caller still
  waits no longer than its own deadline.
- **Fully async:** `fn` must be a coroutine function, and nothing here blocks the event loop.

Timeouts are recorded in TIMEOUTS (provider, op, deadline, UTC) for evidence and logs.
"""
from __future__ import annotations

import asyncio
import contextvars
import inspect
import random
import time
from collections import deque
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable

from . import state

THRESHOLD, COOLDOWN_S, BACKOFF_BASE_S, FOLLOWER_GRACE_S = 5, 30.0, 0.05, 0.01
_deadline: contextvars.ContextVar[float | None] = contextvars.ContextVar("integ_budget_deadline", default=None)
TIMEOUTS: deque = deque(maxlen=1000)
_inflight: dict[tuple, asyncio.Task] = {}
_breakers: dict[str, "Breaker"] = {}


class RetryableError(Exception):
    """A provider error worth retrying (e.g. 429, 503, connection reset)."""


@dataclass
class Result:
    value: Any
    outcome: str  # ok | timeout | disabled | circuit_open | budget | error:<Type>
    ms: float


@dataclass
class Breaker:
    failures: int = 0
    opened_at: float | None = None
    probing: bool = False

    def allow(self, now: float) -> bool:
        if self.opened_at is None:
            return True
        if now - self.opened_at >= COOLDOWN_S and not self.probing:
            self.probing = True  # half-open: exactly one probe
            return True
        return False

    def success(self) -> None:
        self.failures, self.opened_at, self.probing = 0, None, False

    def failure(self, now: float) -> None:
        self.failures += 1
        self.probing = False
        if self.failures >= THRESHOLD:
            self.opened_at = now


def breaker(provider: str) -> Breaker:
    return _breakers.setdefault(provider, Breaker())


def reset() -> None:
    state.reset()
    TIMEOUTS.clear()
    _inflight.clear()
    _breakers.clear()


@contextmanager
def budget(ms: float):
    """Aggregate budget for everything the current request calls out to."""
    token = _deadline.set(time.monotonic() + ms / 1000)
    try:
        yield
    finally:
        _deadline.reset(token)


_call_end: contextvars.ContextVar[float | None] = contextvars.ContextVar("integ_call_end", default=None)


def _left(deadline_s: float) -> float:
    """Seconds left for this call: its own deadline (counted from the start of call()), capped by the budget."""
    now = time.monotonic()
    end = _call_end.get()
    left = deadline_s if end is None else end - now
    d = _deadline.get()
    return left if d is None else min(left, d - now)


async def _attempts(provider, op, fn, deadline_s, retries, retry_on, rng) -> Any:
    attempt = 0
    while True:
        limit = _left(deadline_s)
        if limit <= 0:
            raise TimeoutError("budget")
        try:
            return await asyncio.wait_for(fn(), timeout=limit)
        except asyncio.TimeoutError:
            TIMEOUTS.append({"provider": provider, "op": op, "deadline_ms": round(limit * 1000),
                             "at": datetime.now(timezone.utc).isoformat()})
            raise
        except retry_on:
            attempt += 1
            if attempt > retries:
                raise
            pause = min(rng.uniform(0, BACKOFF_BASE_S * 2 ** attempt), max(0.0, _left(deadline_s) - 0.001))
            await asyncio.sleep(pause)


async def call(provider: str, op: str, fn: Callable[[], Awaitable[Any]], *, fallback: Any, deadline_ms: float,
               key: str | None = None, retries: int = 2, retry_on: tuple = (RetryableError,),
               rng: random.Random | None = None) -> Result:
    if not inspect.iscoroutinefunction(fn):
        raise TypeError("provider calls must be async (no thread or event-loop blocking)")
    t0, deadline_s = time.monotonic(), deadline_ms / 1000
    _call_end.set(t0 + deadline_s)  # the deadline covers the gate checks too
    ms = lambda: round((time.monotonic() - t0) * 1000, 2)  # noqa: E731
    if not await state.usable(provider):
        return Result(fallback, "disabled", ms())
    if _left(deadline_s) <= 0:
        return Result(fallback, "budget", ms())
    br = breaker(provider)
    if not br.allow(time.monotonic()):
        return Result(fallback, "circuit_open", ms())

    async def run() -> tuple[Any, str]:
        try:
            v = await _attempts(provider, op, fn, deadline_s, retries, retry_on, rng or random.Random())
        except (asyncio.TimeoutError, TimeoutError) as e:
            br.failure(time.monotonic())
            return fallback, "budget" if str(e) == "budget" else "timeout"
        except Exception as e:  # noqa: BLE001 - every other provider failure falls back
            br.failure(time.monotonic())
            return fallback, f"error:{type(e).__name__}"
        br.success()
        return v, "ok"

    if key is None:
        v, outcome = await run()
        return Result(v, outcome, ms())
    sf = (provider, op, key)
    task = _inflight.get(sf)
    if task is None:
        task = asyncio.create_task(run())
        _inflight[sf] = task
        task.add_done_callback(lambda _t, sf=sf: _inflight.pop(sf, None))
    try:
        v, outcome = await asyncio.wait_for(asyncio.shield(task), timeout=max(0.0, _left(deadline_s)) + FOLLOWER_GRACE_S)
    except asyncio.TimeoutError:
        return Result(fallback, "timeout", ms())
    return Result(v, outcome, ms())
