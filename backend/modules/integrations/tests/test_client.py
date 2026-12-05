"""Tribe 7 P4 (REQ-9, REQ-10, JRN-6, Q-3, Q-4): the outbound client wrapper against fake providers."""
import asyncio
import json
import os
import random
import time

import pytest

from modules.integrations import client, state
from modules.platform_flags import store
from tests.worker_db import install_small_app_clients  # noqa: E402  REQ-30

P = "test.webhook"


class Fake:
    """A fake provider: counts upstream calls; can stall, fail or answer."""
    def __init__(self, mode="ok", delay=0.0, fail_times=0, exc=client.RetryableError):
        self.calls, self.mode, self.delay, self.fail_times, self.exc = 0, mode, delay, fail_times, exc

    async def refresh(self):
        self.calls += 1
        if self.mode == "stall":
            await asyncio.sleep(30)
        if self.calls <= self.fail_times:
            raise self.exc("upstream says no")
        await asyncio.sleep(self.delay)
        return {"token": "fresh"}


def run(coro):
    install_small_app_clients()
    client.reset()
    return asyncio.run(coro)


def pct(xs, p):
    s = sorted(xs)
    return s[min(len(s) - 1, int(round(p * len(s))) - 1)]


def dump(name, obj):
    if os.environ.get("INTEG_EVIDENCE_DIR"):
        with open(os.path.join(os.environ["INTEG_EVIDENCE_DIR"], name), "w") as f:
            json.dump(obj, f, indent=1)


def test_jrn6_q4_stalled_provider_100_identical_refreshes_one_upstream_call(integ):
    fake = Fake("stall")

    async def go():
        rs = await asyncio.gather(*(client.call(P, "refresh", fake.refresh, fallback={"token": None}, deadline_ms=200,
                                                key="session-1") for _ in range(100)))
        return rs, list(client.TIMEOUTS)
    rs, timeouts = run(go())
    assert fake.calls == 1
    assert all(r.outcome == "timeout" and r.value == {"token": None} for r in rs)
    assert max(r.ms for r in rs) <= 200 + 100 and len(timeouts) == 1
    healthy = Fake(delay=0.05)

    async def go2():
        return await asyncio.gather(*(client.call(P, "refresh", healthy.refresh, fallback=None, deadline_ms=500,
                                                  key="session-2") for _ in range(100)))
    rs2 = run(go2())
    assert healthy.calls == 1 and all(r.outcome == "ok" for r in rs2)
    dump("q4-single-flight.json", {"stalled": {"callers": 100, "upstream_calls": fake.calls, "timeouts_recorded": len(timeouts),
                                               "max_ms": max(r.ms for r in rs)},
                                   "healthy": {"callers": 100, "upstream_calls": healthy.calls}})


class _VirtualClock(asyncio.SelectorEventLoop):
    """T17-R2 (D-53): an event loop on a virtual clock. Time moves only when the loop would sleep with nothing ready
    (it jumps to the next timer), so no neighbour's load can stretch a measurement. A loop that would block with no
    timer waits on real I/O as usual."""
    def __init__(self):
        super().__init__()
        self.now, real = 0.0, self._selector.select

        def select(timeout=None):
            ready = real(0)
            if ready or timeout == 0:
                return ready
            if timeout is None:
                return real(None)
            self.now += timeout
            return []
        self._selector.select = select

    def time(self):
        return self.now


@pytest.mark.load_isolated  # T15-R2: a timing measurement runs alone
def test_q3_p99_to_fallback_when_the_provider_stalls(integ, monkeypatch):
    """T17-R2 (D-53): driven on a virtual clock, so the result is the same on a busy machine.
    - The wrapper's clock is injected (`client.time`) and the event loop's own clock is the same virtual one, so
      the deadline, the stall and the measured `ms` all run on it.
    - The kill-switch read is warmed first, on a real loop: with a 1 s cache, a burst makes one flag read. The
      measured burst then does no real I/O.
    - The limit is unchanged: p99 within deadline + 20 ms. The real wall time of the burst is also bounded, which
      proves no stall was really waited out."""
    fake = Fake("stall")
    install_small_app_clients()
    client.reset()
    assert asyncio.run(state.usable(P)) is True  # warm the kill-switch cache (one real flag read)
    loop = _VirtualClock()
    monkeypatch.setattr(client, "time", type("VirtualTime", (), {"monotonic": staticmethod(loop.time)}))

    async def go():
        return await asyncio.gather(*(client.call(P, f"read-{i}", fake.refresh, fallback="safe", deadline_ms=200)
                                      for i in range(200)))
    wall = time.monotonic()
    try:
        rs = loop.run_until_complete(go())
    finally:
        loop.close()
    wall_s = time.monotonic() - wall
    lat = [r.ms for r in rs]
    assert all(r.value == "safe" and r.outcome == "timeout" for r in rs) and fake.calls == 200
    summary = {"calls": 200, "deadline_ms": 200, "clock": "virtual", "p50_ms": pct(lat, 0.5),
               "p99_ms": pct(lat, 0.99), "max_ms": max(lat), "wall_s": round(wall_s, 3)}
    dump("q3-fallback.json", summary)
    assert summary["p99_ms"] <= 200 + 20  # Plan: deadline + 20 ms
    assert wall_s < 5  # the 30 s stalls were never really waited


def test_retry_only_retryable_classes_with_jitter(integ):
    f1 = Fake(fail_times=2)
    r = run(client.call(P, "a", f1.refresh, fallback=None, deadline_ms=1000, rng=random.Random(1)))
    assert r.outcome == "ok" and f1.calls == 3
    f2 = Fake(fail_times=5, exc=ValueError)
    r = run(client.call(P, "b", f2.refresh, fallback="fb", deadline_ms=1000))
    assert r.outcome == "error:ValueError" and r.value == "fb" and f2.calls == 1
    f3 = Fake(fail_times=10)
    r = run(client.call(P, "c", f3.refresh, fallback="fb", deadline_ms=1000, retries=2))
    assert r.outcome == "error:RetryableError" and f3.calls == 3


def test_circuit_breaker_opens_then_half_open_probe(integ, monkeypatch):
    async def go():
        bad = Fake(fail_times=100, exc=ValueError)
        for _ in range(client.THRESHOLD):
            await client.call(P, "x", bad.refresh, fallback=None, deadline_ms=200)
        r = await client.call(P, "x", bad.refresh, fallback="fb", deadline_ms=200)
        assert r.outcome == "circuit_open" and bad.calls == client.THRESHOLD
        client.breaker(P).opened_at -= client.COOLDOWN_S  # cool-down has passed
        good = Fake()
        r = await client.call(P, "x", good.refresh, fallback=None, deadline_ms=200)
        assert r.outcome == "ok" and client.breaker(P).opened_at is None
    run(go())


def test_aggregate_budget_bounds_sequential_calls(integ):
    async def go():
        stall = Fake("stall")
        t0 = time.monotonic()
        with client.budget(300):
            a = await client.call(P, "a", stall.refresh, fallback=1, deadline_ms=200)
            b = await client.call(P, "b", stall.refresh, fallback=2, deadline_ms=200)
            c = await client.call(P, "c", stall.refresh, fallback=3, deadline_ms=200)
        return a, b, c, (time.monotonic() - t0) * 1000
    a, b, c, total = run(go())
    assert (a.outcome, b.outcome, c.outcome) == ("timeout", "timeout", "budget") and total <= 300 + 50


def test_disabled_provider_gets_no_call_and_sync_functions_are_refused(integ):
    from modules.platform_flags import cli as flags_cli
    db, _ = integ
    flags_cli.set_rule(db, "integrations.test_webhook", "environment", "preview", False, "tests", "kill switch")
    f = Fake()
    r = run(client.call(P, "a", f.refresh, fallback="unavailable", deadline_ms=200))
    assert r.outcome == "disabled" and r.value == "unavailable" and f.calls == 0
    with pytest.raises(TypeError):
        run(client.call(P, "a", lambda: 1, fallback=None, deadline_ms=200))
