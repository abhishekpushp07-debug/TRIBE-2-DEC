"""Tribe 16 P5 · CS-179 storage loss: circuit breaker, isolation, recovery without stampede (REQ-78, REQ-79,
JRN-61, Q-8). Fake store with injected faults only (D-56). Breaker time runs K times faster (`breaker.clock`).
"""
import asyncio
import json
import logging
import re
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from modules.platform_api import budgets
from modules.platform_storage import breaker, provider, reconcile, uploads
from tests.test_t16_p1_uploads import (KB, _measure, _p95, bulk, ident, jpeg, reserve, run, signed_in,  # noqa: F401
                                       stor)
from tests.test_t16_p2_reads import A, fetch, grant, rd, uploaded  # noqa: F401
from tests.test_t16_p3_reconcile import expire

BACKEND = Path(__file__).resolve().parents[1]
K = 20.0  # breaker seconds per real second: OPEN_S 15 -> 0.75 s, RAMP_S 30 -> 1.5 s
SKEW = [0.0]  # breaker seconds a test adds on top (T16-R1: recovery steps are driven, not raced against the CPU)


@pytest.fixture()
def br(rd, monkeypatch):
    base, SKEW[0] = time.monotonic(), 0.0
    monkeypatch.setattr(breaker, "clock", lambda: base + (time.monotonic() - base) * K + SKEW[0])
    monkeypatch.setattr(breaker, "CALL_TIMEOUT_S", 0.5)
    breaker.BREAKER.reset()
    yield rd
    breaker.BREAKER.reset()


async def drive_to_closed(c, auth, aid, step=0.5, max_steps=400) -> int:
    """Advance the breaker clock `step` per admitted read until the ramp has ended (closed, ramp_from None).

    Bounded by steps, not wall time: OPEN_S * 1.2 + the half-open closes + RAMP_S is about 50 breaker seconds, so
    at most about 100 steps however slow the shared CPU is. Returns the steps used."""
    for n in range(max_steps):
        if breaker.BREAKER.state == "closed" and breaker.BREAKER.ramp_from is None:
            return n
        SKEW[0] += step
        r = await grant(c, auth, aid)
        if r.status_code == 201:
            await fetch(c, auth, aid, r.json()["read_grant"])  # a real (fake-store) provider call, recorded
        await asyncio.sleep(0.005)  # lets the spawned health probe run
    raise AssertionError(f"breaker not closed after {max_steps} steps: {breaker.BREAKER.state}")


async def text_calls(c, auth, n):
    ms = []
    for _ in range(n):
        t = time.perf_counter()
        assert (await c.get("/api/v1/auth/me", headers=auth)).status_code == 200
        ms.append((time.perf_counter() - t) * 1000)
    return ms


# ------------------------------------------------------------------------------------- JRN-61, REQ-78
def test_jrn61_errors_open_the_breaker_fail_fast_then_recover_gradually(br, caplog):
    db, sink, fake = br

    async def go(c):
        auth = await signed_in(c, sink, "j61@example.com")
        aid, _ = await uploaded(c, auth, jpeg(4 * KB))
        stale = (await reserve(c, auth, size=100)).json()["upload_id"]
        fake.mode = "error"
        with caplog.at_level(logging.INFO, logger="modules.platform_storage.breaker"):
            first = []
            while breaker.BREAKER.state == "closed" and len(first) < 30:
                g = (await grant(c, auth, aid)).json()["read_grant"]
                first.append((await fetch(c, auth, aid, g)).status_code)
            calls = len(fake.calls)
            fast = [await grant(c, auth, aid), await fetch(c, auth, aid, "x"), await reserve(c, auth, size=100)]
            pools = dict(budgets._IN_FLIGHT)
            assert len(fake.calls) == calls  # no provider call while open
            revoke_ok = (await c.post(f"{A}/{aid}/revoke", headers=auth)).status_code
            expire(db, stale)
            swept = await reconcile.run_pass(uploads.db())  # the P3 sweeper needs no provider
            fake.mode = None
            t0 = time.monotonic()
            seen = []
            while breaker.BREAKER.state != "closed" or breaker.BREAKER.ramp_from is not None:
                r = await c.post(f"{A}/{stale}/read-grant", headers=auth)  # gated; 404 once admitted
                seen.append(breaker.BREAKER.state)
                if r.status_code == 404:  # admitted: stands in for a successful provider call
                    breaker.BREAKER.record(True)
                await asyncio.sleep(0.01)
                SKEW[0] += 0.25  # T16-R1: at least 0.25 breaker s per step, so the bound is steps, not CPU time
                if len(seen) > 800:
                    break
        return first, fast, pools, revoke_ok, swept, seen, time.monotonic() - t0

    first, fast, pools, revoke_ok, swept, seen, recover_s = run(go)
    assert first[-1] == 503 and len(first) <= breaker.MIN_CALLS  # the window also holds the upload's successful put
    for r in fast:
        assert r.status_code == 503 and r.json()["code"] == "storage_unavailable"
        assert 2 <= int(r.headers["retry-after"]) <= breaker.OPEN_S * 1.2 + breaker.SPREAD_S + 1
    assert pools["media"] == 0 and pools["upload"] == 0  # refused before any pool slot
    assert revoke_ok == 200 and swept["abandoned"] == 1
    assert {"probing", "half_open", "closed"} <= set(seen) and breaker.BREAKER.state == "closed"
    msgs = [r.getMessage() for r in caplog.records]
    assert sum("storage breaker open" in m for m in msgs) == 1 and sum("storage breaker closed" in m for m in msgs) == 1
    assert all("@" not in m and "acc_" not in m and "tribe/" not in m for m in msgs)
    doc = db.storage_controls.find_one({"_id": "breaker"})
    assert doc["trips"] == 1 and doc["state"] == "closed" and doc["opened_at"]
    _measure("JRN-61", {"failed_reads_to_trip": len(first), "fail_fast": [r.status_code for r in fast],
                        "retry_after_s": sorted(int(r.headers["retry-after"]) for r in fast),
                        "pools_while_open": {k: pools[k] for k in ("media", "upload")},
                        "states_seen_on_recovery": sorted(set(seen)), "recovery_real_s": round(recover_s, 2),
                        "warnings": 1, "cleared": 1})


# ------------------------------------------------------------------------------------------- Q-8 isolation
@pytest.mark.load_isolated  # T16-R1: a +20 ms p95 latency Must; a neighbour's load must not be measured (T15-R2)
@pytest.mark.parametrize("mode", ["error", "timeout", "hang"])
def test_q8_storage_faults_never_slow_sign_in_or_text(br, mode, monkeypatch):
    db, sink, fake = br
    monkeypatch.setattr(breaker, "clock", time.monotonic)  # real time here: a 0.5 s hang must count in a 10 s window
    monkeypatch.setitem(budgets.CLASSES, "upload", budgets.CLASSES["upload"].__class__(
        **{**budgets.CLASSES["upload"].__dict__, "cap": 64}))

    async def go(c):
        auth = await signed_in(c, sink, f"q8{mode}@example.com")
        aid, _ = await uploaded(c, auth, jpeg(4 * KB))
        before = await text_calls(c, auth, 60)
        fake.mode = mode
        stop = asyncio.Event()

        async def hammer(i):
            n = 0
            while not stop.is_set():
                if i % 2:
                    g = await grant(c, auth, aid)
                    if g.status_code == 201:
                        await fetch(c, auth, aid, g.json()["read_grant"])
                else:
                    await reserve(c, auth, size=100)
                n += 1
                await asyncio.sleep(0.05)
            return n
        tasks = [asyncio.create_task(hammer(i)) for i in range(16)]
        await asyncio.sleep(0.1)
        during = await text_calls(c, auth, 60)  # while the faults start (the breaker may still be closed)
        t0 = time.monotonic()
        while breaker.BREAKER.state == "closed" and time.monotonic() - t0 < 5:
            await asyncio.sleep(0.05)
        opened_after_s = round(time.monotonic() - t0, 2)
        during += await text_calls(c, auth, 60)  # and once it is open
        t = time.perf_counter()
        signin = await signed_in(c, sink, f"q8{mode}2@example.com", "9.9.9.4")
        signin_ms = (time.perf_counter() - t) * 1000
        stop.set()
        n = sum(await asyncio.gather(*tasks))
        return before, during, signin, signin_ms, n, opened_after_s

    before, during, signin, signin_ms, n, opened_after_s = run(go)
    delta = _p95(during) - _p95(before)
    _measure(f"Q-8 {mode}", {"text_p95_before_ms": round(_p95(before), 2), "text_p95_during_ms": round(_p95(during), 2),
                             "delta_ms": round(delta, 2), "sign_in_ms": round(signin_ms, 1), "storage_requests": n,
                             "breaker_opened_after_s": opened_after_s, "breaker": breaker.BREAKER.state})
    assert signin["authorization"] and delta <= 20  # Must +20 ms p95
    assert breaker.BREAKER.state != "closed"  # every fault kind trips it


# ------------------------------------------------------------------------------------ REQ-79: no stampede
@pytest.mark.load_isolated  # T18-R1 (D-53): a sped-up wall-clock breaker ramp; a neighbour's load must not stall it
def test_recovery_readmits_gradually_and_keeps_the_provider_rate_within_budget(br):
    db, sink, fake = br

    async def go(c):
        auth = await signed_in(c, sink, "herd@example.com")
        aid, _ = await uploaded(c, auth, jpeg(2 * KB))
        stop = asyncio.Event()

        async def client(i):
            await asyncio.sleep(i * 0.025)  # steady arrivals: about 40 clients over 1 s
            g, uses = None, 0
            while not stop.is_set():
                if g is None or uses >= 3:
                    r = await grant(c, auth, aid)
                    if r.status_code != 201:
                        await asyncio.sleep(int(r.headers.get("retry-after", "1")) / K)
                        continue
                    g, uses = r.json()["read_grant"], 0
                r = await fetch(c, auth, aid, g)
                uses += 1
                await asyncio.sleep(int(r.headers.get("retry-after", "0")) / K if r.status_code == 503 else 1.0)
        tasks = [asyncio.create_task(client(i)) for i in range(40)]
        await asyncio.sleep(2.0)
        t_out = time.monotonic()
        fake.mode = "error"  # the outage
        await asyncio.sleep(1.5)
        fake.mode = None
        t_rec = time.monotonic()
        await asyncio.sleep(3.0)
        stop.set()
        await asyncio.gather(*tasks)
        after_window = breaker.BREAKER.state  # the measured window is over; nothing below is counted in it
        steps = await drive_to_closed(c, auth, aid)
        return t_out, t_rec, after_window, steps

    t_out, t_rec, after_window, steps = run(go)
    calls = [x for x in fake.calls if x < t_rec + 3.0]

    def per_s(a, b):
        return sum(1 for x in calls if a <= x < b) / (b - a)
    steady = per_s(t_out - 1.0, t_out)
    windows = [per_s(t_rec + i * 0.25, t_rec + (i + 1) * 0.25) for i in range(12)]
    peak = max(windows)
    budget = 1.5 * steady + 5
    _measure("recovery", {"steady_calls_per_s": round(steady, 1), "peak_calls_per_s_after_recovery": round(peak, 1),
                          "budget_calls_per_s": round(budget, 1), "windows_per_s": [round(w, 1) for w in windows],
                          "calls_during_outage_per_s": round(per_s(t_out + 0.3, t_rec), 1), "time_scale": K})
    assert peak <= budget, (steady, windows)
    assert after_window in ("half_open", "closed")  # the provider is back: the breaker has left open by then
    assert breaker.BREAKER.state == "closed" and breaker.BREAKER.ramp_from is None, steps  # and recovery completes


# --------------------------------------------------------------------------------------- ops override
def test_operator_can_force_open_close_and_hand_back_audited(br):
    db, sink, fake = br
    name = db.name

    def cli(*a):
        return subprocess.run([sys.executable, "-m", "modules.platform_storage.ops", "breaker", *a, "--db", name],
                              cwd=BACKEND, capture_output=True, text=True, timeout=60)
    assert cli("--open", "--operator", "me@example.com", "--reason", "x").returncode != 0

    async def go(c):
        auth = await signed_in(c, sink, "force@example.com")
        aid, _ = await uploaded(c, auth, jpeg(2 * KB))
        out = {}
        for mode in ("open", "close", "auto"):
            assert cli(f"--{mode}", "--operator", "tests", "--reason", "incident_drill").returncode == 0
            await breaker.BREAKER.refresh()
            if mode == "close":
                fake.mode = "error"  # forced closed: requests go through even while the store fails
            out[mode] = (await grant(c, auth, aid)).status_code
            fake.mode = None
        return out

    out = run(go)
    assert out == {"open": 503, "close": 201, "auto": 201}
    assert [a["mode"] for a in db.storage_audit.find({"kind": "breaker_forced"}).sort("at", 1)] == ["open", "closed", "auto"]
    r = subprocess.run([sys.executable, "-m", "modules.platform_storage.ops", "status", "--db", name], cwd=BACKEND,
                       capture_output=True, text=True, timeout=60)
    assert json.loads(r.stdout)["breaker"]["forced"] is None


# ------------------------------------------------------------------------------------- the text-only path
ALLOWED = {"platform_events/ops.py": "the CLI-only reconcile alarm (P3), never on a request or worker path",
           # T17 P3 (D-61 pending): the avatar sanitise step, in the upload pool behind the storage breaker gate
           "profile/avatar.py": "the avatar sanitise step (POST/DELETE /profile/me/avatar): upload pool, breaker-gated",
           "profile/routes.py": "registers the avatar route's upload pool and breaker gate; text routes never call storage",
           # T18 P3b-2: the erase runner's stage 3 calls storage's public step; a worker path, never a request
           "identity/erasure.py": "the erase runner's stage 3 (disposition.erase_owner), in the events worker only",
           # T19 P3a-1: the audited case read issues a staff-bound avatar read grant (a grant row, no provider call)
           "safety/staff.py": "the case read's staff-bound avatar read grant (reads.issue): metadata only, no provider call",
           # T19 P3a-2: the restore check reads T16 holds (disposition.holds_for): metadata only, no provider call
           "safety/actions.py": "the unhide check's T16 hold lookup (disposition.holds_for) and, T20 P1, the case_evidence retain hold and its release (disposition.retain, release): metadata only",
           "safety/appeal_decisions.py": "T20 P2a2-2, a reversal's legal-hold check on the evidence asset (disposition.held): metadata only",
           "safety/legal.py": "T20 P3a-1, `legal release` lifts the instruction's T16 legal hold (disposition.release): metadata only"}


def test_nothing_outside_storage_imports_storage():
    hits = []
    for f in (BACKEND / "modules").rglob("*.py"):
        rel = f.relative_to(BACKEND / "modules").as_posix()
        if rel.startswith("platform_storage/") or "/tests/" in rel:
            continue
        if re.search(r"^\s*(from|import)\s+modules\.platform_storage", f.read_text(), re.M) and rel not in ALLOWED:
            hits.append(rel)
    assert hits == [], hits


def test_text_routes_never_touch_the_storage_client(br, monkeypatch):
    db, sink, fake = br

    class Tripwire:
        name = "tripwire"

        async def put(self, *a):
            raise AssertionError("storage touched")
        get = health = put
    provider.use(Tripwire())
    monkeypatch.setattr(breaker.BREAKER, "state", "open")
    monkeypatch.setattr(breaker.BREAKER, "open_until", breaker.clock() + 1e6)

    async def go(c):
        auth = await signed_in(c, sink, "text@example.com")
        return [(await c.get("/api/v1/auth/me", headers=auth)).status_code,
                (await c.get("/api/v1/auth/methods", headers=auth)).status_code]

    assert run(go) == [200, 200]
