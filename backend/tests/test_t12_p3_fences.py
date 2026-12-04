"""Tribe 12 P3 · CS-162 endpoint fences (REQ-10-13, JRN-6, JRN-7, Q-4, Q-5)."""
import asyncio
import json
import os
import secrets
import sys
import time
from pathlib import Path

import httpx
import pytest
from pymongo import MongoClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity.tests.support import H, MEASURE_DIR, app, email_ticket, ident  # noqa: E402,F401
from modules.platform_api import budgets, fence  # noqa: E402
from modules.platform_api.budgets import BudgetMiddleware  # noqa: E402
from modules.platform_api.idempotency import IdempotencyMiddleware  # noqa: E402
from modules.platform_flags import cli as flags_cli  # noqa: E402
from modules.platform_flags import store  # noqa: E402

A, ME, DEV, MET = "/api/v1/auth", "/api/v1/auth/me", "/api/v1/auth/devices", "/api/v1/auth/methods"
ENV = "preview"


@pytest.fixture
def fdb(ident, monkeypatch):  # noqa: F811
    monkeypatch.setenv("APP_URL", "https://t12.preview.example.invalid")  # the flags environment is "preview"
    d = MongoClient(os.environ["MONGO_URL"], tz_aware=True)[os.environ["FLAGS_DB_NAME"]]
    yield ident, d
    for m in fence.MODES:
        for t in ("me", "devices_list", "devices"):
            d.flags_rules.delete_many({"key": fence.key(t, m)})
    d.flags_emergency.delete_many({"target": {"$regex": "^key:fence\\."}})
    d.flags_meta.update_one({"_id": "epoch"}, {"$inc": {"n": 1}}, upsert=True)


def _run(fn):
    async def go():
        budgets.reset()
        store.reset_cache()
        stack = BudgetMiddleware(IdempotencyMiddleware(app()))
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=stack), base_url="http://t", headers=H) as c:
            return await fn(c)
    return asyncio.run(go())


async def _session(c, sink, email, ip):
    t = await email_ticket(c, sink, email, ip)
    r = await c.post(f"{A}/session", json={"ticket": t["ticket"], "age_confirmed": True}, headers={"x-forwarded-for": ip})
    assert r.status_code == 200, r.text
    return r.json()


def _b(s):
    return {"authorization": f"Bearer {s['access_token']}"}


async def _until(c, s, want, limit=8.0):
    t0 = time.perf_counter()
    while time.perf_counter() - t0 < limit:
        r = await c.get(DEV, headers=_b(s))
        if r.status_code == want:
            return time.perf_counter() - t0, r
        await asyncio.sleep(0.05)
    raise AssertionError(f"not {want} within {limit}s")


def test_jrn6_q4_q5_disable_devices_list_under_load_then_clear_5_runs(fdb):
    (_db, sink, _), d = fdb
    audit0 = d.flags_audit.count_documents({"key": {"$regex": "^fence\\.devices_list"}})

    async def f(c):
        s = await _session(c, sink, "t12-fence@example.com", "9.5.1.1")
        other = [await _session(c, sink, f"t12-load{i}@example.com", f"9.5.2.{i}") for i in range(8)]
        stop, load = asyncio.Event(), []

        async def hammer(u):
            while not stop.is_set():
                for path in (ME, MET):
                    r = await c.get(path, headers=_b(u))
                    load.append((path, r.status_code))
                await asyncio.sleep(0.15)  # ~13 calls/s per actor, within its own budget
        workers = [asyncio.ensure_future(hammer(u)) for u in other]
        runs = []
        for i in range(5):
            t = time.perf_counter()
            fence.fence(d, "devices_list", "disabled", "t12-test", f"run {i}", "10m", ENV)
            on, r = await _until(c, s, 503)
            assert r.json()["code"] == "endpoint_fenced" and r.headers["retry-after"] == str(fence.RETRY_AFTER_S)
            assert r.headers["content-type"] == "application/problem+json"
            fenced_me = (await c.get(ME, headers=_b(s))).status_code  # every other route keeps working
            fence.clear(d, "devices_list", "t12-test", f"run {i}", ENV)
            off, _ = await _until(c, s, 200)
            runs.append({"apply_s": round(on, 2), "clear_s": round(off, 2), "profile_while_fenced": fenced_me,
                         "total_s": round(time.perf_counter() - t, 2)})
        stop.set()
        await asyncio.gather(*workers)
        return runs, load
    runs, load = _run(f)
    errors = [x for x in load if x[1] != 200]
    assert errors == [] and len(load) > 50  # Q-4: 0 errors on the unfenced routes
    assert all(r["profile_while_fenced"] == 200 for r in runs)
    assert max(max(r["apply_s"], r["clear_s"]) for r in runs) <= 5.0  # Q-5 must
    audit = d.flags_audit.count_documents({"key": {"$regex": "^fence\\.devices_list"}}) - audit0
    assert audit == 5 * 3  # one fence + two clears (both modes) per run
    (MEASURE_DIR / "t12_q4_q5.json").write_text(json.dumps({
        "runs": runs, "apply_max_s": max(r["apply_s"] for r in runs), "clear_max_s": max(r["clear_s"] for r in runs),
        "unfenced_requests_under_load": len(load), "unfenced_errors": len(errors), "audit_entries": audit}))


def test_jrn7_shared_route_ordinary_user_fenced_emergency_callers_pass_on_own_quota(fdb):
    (_db, sink, _), d = fdb
    probe_name = f"tribe_probe_t12{secrets.token_hex(3)}"

    async def f(c):
        u = await _session(c, sink, "t12-shared@example.com", "9.5.3.1")
        from modules.identity import accounts, sessions
        from modules.identity import routes as id_routes
        dd = id_routes.db()
        acc, _ = await accounts.resolve_or_create(dd, "email_otp", "t12-shared@example.com", "t12-shared@example.com", True)
        extra = [{"session_id": (await sessions.issue(dd, acc, "ios")).session_id} for _ in range(fence.EMERGENCY[1] + 3)]
        fence.fence(d, "devices", "disabled", "t12-test", "shared route", "10m", ENV)
        _, user = await _until(c, u, 503)
        from modules.platform_probe import tokens
        tok = tokens.mint(MongoClient(os.environ["MONGO_URL"], tz_aware=True)[probe_name])
        operator = await c.get(DEV, headers={**_b(u), "x-probe-token": tok})
        forged = await c.get(DEV, headers={**_b(u), "x-probe-token": f"pt1.{probe_name[12:]}.{'A' * 43}"})
        ends = [(await c.delete(f"{DEV}/{x['session_id']}", headers=_b(u))).status_code for x in extra]
        rename = await c.patch(f"{DEV}/{u['session_id']}", json={"label": "x"}, headers=_b(u))
        d2 = MongoClient(os.environ["MONGO_URL"])
        d2.drop_database(probe_name)
        return user, operator, forged, ends, rename
    user, operator, forged, ends, rename = _run(f)
    assert user.json()["code"] == "endpoint_fenced"
    assert operator.status_code == 200  # an operator check passes
    assert forged.status_code == 503  # a made-up probe token does not
    burst = fence.EMERGENCY[1]
    assert ends[:burst] == [200] * burst and 429 in ends[burst:]  # account security passes, under its own quota
    assert rename.status_code == 503  # an ordinary write on the shared route stays fenced


def test_throttle_caps_the_route_and_emergency_off_lifts_a_fence(fdb):
    (_db, sink, _), d = fdb

    async def f(c):
        u = await _session(c, sink, "t12-thr@example.com", "9.5.4.1")
        fence.fence(d, "devices_list", "throttle", "t12-test", "throttle", "10m", ENV)
        await asyncio.sleep(1.2)
        burst = await asyncio.gather(*[c.get(DEV, headers=_b(u)) for _ in range(30)])
        fence.clear(d, "devices_list", "t12-test", "throttle off", ENV)
        fence.fence(d, "devices_list", "disabled", "t12-test", "for emergency-off", "10m", ENV)
        await _until(c, u, 503)
        flags_cli.emergency(d, True, "t12-test", "lift the fence now", key=fence.key("devices_list", "disabled"))
        lifted, _ = await _until(c, u, 200)
        return burst, lifted
    burst, lifted = _run(f)
    codes = [r.status_code for r in burst]
    assert 0 < codes.count(200) <= fence.THROTTLE[1] + 2 and codes.count(503) >= 30 - fence.THROTTLE[1] - 2
    assert all(r.json().get("mode") == "throttle" for r in burst if r.status_code == 503)
    assert lifted <= 5.0


def test_needs_expiry_and_fails_open_when_the_store_is_down(fdb, monkeypatch):
    (_db, _sink, _), d = fdb
    with pytest.raises(flags_cli.ChangeRefused):
        fence.fence(d, "me", "disabled", "t12-test", "no expiry", "", ENV)
    fence.fence(d, "me", "disabled", "t12-test", "store down", "10m", ENV)

    async def broken():
        raise store.SnapshotUnavailable("down")
    monkeypatch.setattr(store, "snapshot", broken)
    assert asyncio.run(fence.active(["me"])) == {}
