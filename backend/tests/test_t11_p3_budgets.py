"""Tribe 11 P3 · CS-159 budgets and the trusted client IP (REQ-12-16, JRN-7-10, Q-4-7), plus Q-1/Q-2 per mutation route."""
import pytest  # noqa: E402  T17-R2: the load_isolated marker
import asyncio
import json
import statistics
import sys
import time
from pathlib import Path

import httpx
from starlette.requests import Request

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity import accounts, devices, email_otp, google, security, sessions
from modules.identity import routes as id_routes
from modules.identity.tests.support import MEASURE_DIR, H, app, email_ticket, ident  # noqa: F401
from modules.platform_api import budgets
from modules.platform_api.budgets import Budget, BudgetMiddleware
from modules.platform_api.client_ip import from_headers
from modules.platform_api.idempotency import IdempotencyMiddleware
from modules.platform_probe import routes as probe_routes

A, S, ME, DEV = "/api/v1/auth", "/api/v1/auth/session", "/api/v1/auth/me", "/api/v1/auth/devices"
NAT = {"x-forwarded-for": "203.0.113.200"}


def _run(fn, bare=False):
    async def go():
        budgets.reset()
        a = app()
        stack = BudgetMiddleware(IdempotencyMiddleware(a))
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=stack), base_url="http://t", headers=H) as c, \
                httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://t", headers=H) as raw:
            return await (fn(c, raw) if bare else fn(c))
    return asyncio.run(go())


async def _session(c, sink, email, ip="9.9.9.9"):
    v = await email_ticket(c, sink, email, ip)
    r = await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True}, headers={"x-forwarded-for": ip})
    assert r.status_code == 200, r.text
    return r.json()


def _bearer(s, extra=None):
    return {"authorization": f"Bearer {s['access_token']}", **(extra or {})}


def _p95(xs):
    return statistics.quantiles(xs, n=20)[18] if len(xs) >= 20 else max(xs)


def _problem(r, status, code):
    assert r.status_code == status, (r.status_code, r.text)
    assert r.headers["content-type"] == "application/problem+json"
    b = r.json()
    assert b["type"] == "about:blank" and b["status"] == status and b["code"] == code and b["title"]


# ---------------------------------------------------------------------------------------------- REQ-16, JRN-10
def test_one_trusted_client_ip_function_right_most_hop():
    def req(xff):
        scope = {"type": "http", "headers": [(b"x-forwarded-for", xff.encode())] if xff else [], "client": ("10.0.0.9", 1)}
        return Request(scope)
    for xff, want in (("198.51.100.7", "198.51.100.7"), ("6.6.6.6, 198.51.100.7", "198.51.100.7"),
                      ("1.1.1.1,2.2.2.2 , 198.51.100.7", "198.51.100.7"), ("", "10.0.0.9")):
        assert id_routes.client_ip(req(xff)) == probe_routes.client_key(req(xff)) == from_headers(xff, "10.0.0.9") == want


def test_jrn10_spoofed_first_hop_cannot_dodge_or_charge_someone_else(ident):  # noqa: F811

    async def f(c):
        out = []
        for i in range(email_otp.MAX_PER_IP + 1):  # a new spoofed first hop each time, the same real hop
            r = await c.post(f"{A}/email/request", json={"email": f"p3-spoof{i}@example.com"},
                             headers={"x-forwarded-for": f"10.9.{i}.1, 198.51.100.50"})
            out.append(r.status_code)
        victim = await c.post(f"{A}/email/request", json={"email": "p3-victim@example.com"},
                              headers={"x-forwarded-for": "198.51.100.50, 198.51.100.51"})
        return out, victim.status_code
    out, victim = _run(f)
    assert out[:-1] == [200] * email_otp.MAX_PER_IP and out[-1] == 429  # the real hop is counted
    assert victim == 200  # naming 198.51.100.50 as a first hop charges nothing to it


# ---------------------------------------------------------------------------------------------- JRN-8
def test_jrn8_rate_413_504_canonical_and_other_actors_unaffected(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    p = budgets.CLASSES["protected"]
    monkeypatch.setitem(budgets.CLASSES, "protected", Budget(p.body, 0.3, p.cap, 0.01, 3, p.ip_rate, p.ip_burst))
    real = devices.list_devices

    async def slow(*a, **k):
        if k.get("limit", a[4] if len(a) > 4 else 50) == 7:
            await asyncio.sleep(1.0)
        return await real(*a, **k)
    monkeypatch.setattr(devices, "list_devices", slow)

    async def f(c):
        one = await _session(c, sink, "p3-rate1@example.com", "9.9.1.1")
        two = await _session(c, sink, "p3-rate2@example.com", "9.9.1.2")
        mine = [await c.get(ME, headers=_bearer(one)) for _ in range(4)]
        other = await c.get(ME, headers=_bearer(two))
        big = await c.post(f"{A}/email/verify", content=b'{"email":"' + b"x" * (17 * 1024) + b'","code":"123456"}',
                           headers={"content-type": "application/json"})
        late = await c.get(DEV, params={"limit": 7}, headers=_bearer(two))
        return mine, other, big, late
    mine, other, big, late = _run(f)
    assert [r.status_code for r in mine[:3]] == [200] * 3
    _problem(mine[3], 429, "rate_limited")
    assert int(mine[3].headers["retry-after"]) >= 1
    assert other.status_code == 200  # another actor on the same IP is unaffected
    _problem(big, 413, "body_too_large")
    _problem(late, 504, "deadline_exceeded")


# ---------------------------------------------------------------------------------------------- JRN-7, Q-4, Q-5
@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_jrn7_q4_q5_protected_saturated_sheds_at_once_priority_stays_fast(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    cap = 8
    p = budgets.CLASSES["protected"]
    monkeypatch.setitem(budgets.CLASSES, "protected", Budget(p.body, p.deadline, cap, 1000, 10000, 1e6, 10**7))
    real = devices.list_devices

    async def slow(*a, **k):
        await asyncio.sleep(2.0)
        return await real(*a, **k)
    monkeypatch.setattr(devices, "list_devices", slow)

    async def timed(coro):
        t = time.perf_counter()
        r = await coro
        return r, (time.perf_counter() - t) * 1000

    async def f(c):
        reader = await _session(c, sink, "p3-reader@example.com", "9.9.2.1")
        victim = await _session(c, sink, "p3-locked@example.com", "9.9.2.2")
        leaver = await _session(c, sink, "p3-leaver@example.com", "9.9.2.3")
        tickets = [(await email_ticket(c, sink, f"p3-start{i}@example.com", f"9.9.3.{i}"))["ticket"] for i in range(20)]
        flood = [asyncio.ensure_future(timed(c.get(DEV, headers=_bearer(reader)))) for _ in range(2 * cap)]
        await asyncio.sleep(0.1)
        starts = [await timed(c.post(S, json={"ticket": t, "age_confirmed": True})) for t in tickets]
        out = await timed(c.post(f"{A}/signout", headers=_bearer(leaver)))
        acc = (await id_routes.db().identity_sessions.find_one({"_id": victim["session_id"]}))["account_id"]
        await security.lock(id_routes.db(), acc, "compromised", "t11-test")  # the operator lock runs meanwhile
        flooded = await asyncio.gather(*flood)
        locked = await c.get(ME, headers=_bearer(victim))
        return flooded, starts, out, locked
    flood, starts, out, locked = _run(f)
    served = [ms for r, ms in flood if r.status_code == 200]
    shed = [(r, ms) for r, ms in flood if r.status_code == 503]
    assert len(served) == cap and len(shed) == cap  # 2x the cap: exactly the extra half is shed
    for r, ms in shed:
        _problem(r, 503, "overloaded")
        assert r.headers["retry-after"] == "1" and ms < 200  # at once, no queue (Q-5)
    assert all(ms < 2500 for ms in served)  # Q-5: nobody waited for a slot
    assert all(r.status_code == 200 for r, _ in starts) and out[0].status_code == 200
    assert locked.status_code == 401 or locked.status_code == 403
    p95 = _p95([ms for _, ms in starts])
    assert p95 < 500  # Q-4 must
    (MEASURE_DIR / "t11_q4_q5.json").write_text(json.dumps({
        "protected_cap": cap, "protected_sent": 2 * cap, "served": len(served), "shed_503": len(shed),
        "shed_max_ms": round(max(ms for _, ms in shed), 1), "waiting_beyond_cap": sum(1 for ms in served if ms > 2500),
        "session_start_n": len(starts), "session_start_p95_ms": round(p95, 1), "signout": out[0].status_code,
        "locked_after": locked.status_code}))


# ---------------------------------------------------------------------------------------------- JRN-9, Q-6
def test_jrn9_q6_campus_nat_300_actors_one_ip_all_served(ident):  # noqa: F811
    _db, _sink, _ = ident

    async def f(c):
        d, toks = id_routes.db(), []
        for i in range(300):
            addr = f"p3-nat{i}" + chr(64) + "example.invalid"
            acc, _ = await accounts.resolve_or_create(d, "email_otp", addr, addr, True)
            toks.append((await sessions.issue(d, acc, "web")).access_token)
        codes = []
        for _round in range(5):
            for i in range(0, 300, 50):
                rs = await asyncio.gather(*[c.get(ME, headers={"authorization": f"Bearer {t}", **NAT})
                                            for t in toks[i:i + 50]])
                codes += [r.status_code for r in rs]
        greedy = [(await c.get(ME, headers={"authorization": f"Bearer {toks[0]}", **NAT})).status_code
                  for _ in range(2 * budgets.CLASSES["protected"].actor_burst)]
        neighbour = await c.get(ME, headers={"authorization": f"Bearer {toks[1]}", **NAT})
        return codes, greedy, neighbour
    codes, greedy, neighbour = _run(f)
    assert codes.count(200) == 1500  # Q-6: 100% of 300 actors on one IP served
    assert 429 in greedy and neighbour.status_code == 200  # only the actor over its own budget is limited
    (MEASURE_DIR / "t11_q6.json").write_text(json.dumps({"actors": 300, "one_ip": True, "calls": len(codes),
                                                         "served": codes.count(200), "served_share": codes.count(200) / len(codes),
                                                         "greedy_429": greedy.count(429), "neighbour": neighbour.status_code}))


# ---------------------------------------------------------------------------------------------- Q-7
def test_q7_middleware_overhead_on_me(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    p = budgets.CLASSES["protected"]  # the same code path; only a budget large enough for 220 calls by one actor
    monkeypatch.setitem(budgets.CLASSES, "protected", Budget(p.body, p.deadline, p.cap, 1000, 10000, p.ip_rate, p.ip_burst))

    async def f(c, raw):
        s = await _session(c, sink, "p3-q7@example.com")
        h = _bearer(s)
        for _ in range(20):  # warm up both paths
            await c.get(ME, headers=h)
            await raw.get(ME, headers=h)
        before, after = [], []
        for _ in range(200):
            t = time.perf_counter()
            assert (await raw.get(ME, headers=h)).status_code == 200
            before.append((time.perf_counter() - t) * 1000)
            t = time.perf_counter()
            assert (await c.get(ME, headers=h)).status_code == 200
            after.append((time.perf_counter() - t) * 1000)
        return before, after
    before, after = _run(f, bare=True)
    added = _p95(after) - _p95(before)
    assert added < 10  # Q-7 must
    (MEASURE_DIR / "t11_q7.json").write_text(json.dumps({"calls": 200, "p95_before_ms": round(_p95(before), 2),
                                                         "p95_after_ms": round(_p95(after), 2),
                                                         "p95_added_ms": round(added, 2)}))


# ---------------------------------------------------------------------------------------------- Q-1, Q-2 per route
def test_q1_q2_every_mutation_route(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    calls: dict[str, int] = {}
    for k, b in list(budgets.CLASSES.items()):  # Q-1 measures idempotency: budgets wide enough for 52 calls per route
        monkeypatch.setitem(budgets.CLASSES, k, Budget(b.body, b.deadline, 1000, 1000, 10000, 1e6, 10**7))

    def stub(mod, name, value, label):
        async def f(*a, **k):
            calls[label] = calls.get(label, 0) + 1
            await asyncio.sleep(0.05)  # widen the race window
            return value
        monkeypatch.setattr(mod, name, f)

    def stubs():
        from fastapi.responses import JSONResponse
        monkeypatch.setattr(id_routes, "issued_response", lambda request, issued: JSONResponse({"session": "issued"}))
        stub(email_otp, "verify_code", {"ticket": "t" * 32, "needs_age_confirmation": False}, "identity.email.verify")
        stub(google, "exchange", {"ticket": "g" * 32, "needs_age_confirmation": False}, "identity.google.exchange")
        stub(sessions, "start_session", None, "identity.session.start")
        stub(sessions, "refresh", None, "identity.session.refresh")
        stub(sessions, "revoke_family", None, "identity.signout")
        stub(devices, "rename", True, "identity.devices.rename")
        stub(devices, "end", True, "identity.devices.end")
        stub(devices, "end_others", 0, "identity.devices.signout_others")
        stub(email_otp, "spend_code", "p3-backup@example.com", "identity.methods.email.verify")
        stub(accounts, "add_email", None, "identity.methods.email.verify:add")
        stub(accounts, "remove_method", True, "identity.methods.remove")

    async def f(c):
        s = await _session(c, sink, "p3-routes@example.com")
        stubs()
        sid, h = s["session_id"], _bearer(s)
        routes = {  # route id: (method, path, body, other body or other path)
            "identity.email.verify": ("POST", f"{A}/email/verify", {"email": "q@example.com", "code": "123456"},
                                      {"email": "q@example.com", "code": "654321"}),
            "identity.google.exchange": ("POST", f"{A}/google/exchange", {"session_id": "gs-1"}, {"session_id": "gs-1",
                                                                                               "x": 1}),
            "identity.session.start": ("POST", S, {"ticket": "k" * 32, "age_confirmed": True},
                                       {"ticket": "k" * 32, "age_confirmed": False}),
            "identity.session.refresh": ("POST", f"{A}/refresh", {"refresh_token": "r" * 40},
                                         {"refresh_token": "r" * 40, "x": 1}),
            "identity.signout": ("POST", f"{A}/signout", None, {"x": 1}),
            "identity.devices.rename": ("PATCH", f"{DEV}/{sid}", {"label": "One"}, {"label": "Two"}),
            "identity.devices.end": ("DELETE", f"{DEV}/ses_other0000000000000000000001", None,
                                     f"{DEV}/ses_other0000000000000000000002"),
            "identity.devices.signout_others": ("POST", f"{DEV}/signout-others", None, {"x": 1}),
            "identity.methods.email.verify": ("POST", f"{A}/methods/email/verify",
                                              {"email": "p3-backup@example.com", "code": "123456"},
                                              {"email": "p3-backup@example.com", "code": "111111"}),
            "identity.methods.remove": ("DELETE", f"{A}/methods/m_1", None, f"{A}/methods/m_2"),
        }
        out = {}
        for rid, (method, path, body, other) in routes.items():
            key = {"Idempotency-Key": ("q1-" + rid.replace(".", "-"))[:64].ljust(16, "x")}
            hh = {**h, **key}

            def send(p=path, b=body, m=method, hh=hh):
                return c.request(m, p, headers=hh, **({"json": b} if b is not None else {}))
            burst = await asyncio.gather(*[send() for _ in range(50)])
            again = await send()
            diff = await (send(p=other) if isinstance(other, str) else send(b=other))
            out[rid] = ([r.status_code for r in burst], again.status_code, again.headers.get("idempotent-replayed"),
                        diff.status_code, diff.json().get("code"))
        return out
    out = _run(f)
    report = {}
    for rid, (burst, again, replayed, diff, code) in out.items():
        effects = calls.get(rid, 0)
        assert effects == 1, (rid, effects, burst)  # Q-1: 0 duplicate effects on every route
        assert set(burst) <= {200, 409} and again == 200 and replayed == "true", (rid, burst, again)
        assert (diff, code) == (409, "idempotency_conflict"), (rid, diff, code)  # Q-2: 100%
        report[rid] = {"effects": effects, "duplicates": effects - 1, "conflict_409": True}
    assert calls["identity.methods.email.verify:add"] == 1
    (MEASURE_DIR / "t11_q1_q2_routes.json").write_text(json.dumps(report))
