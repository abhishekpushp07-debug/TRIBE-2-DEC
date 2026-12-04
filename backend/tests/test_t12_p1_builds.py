"""Tribe 12 P1 · CS-160 client builds (REQ-1-5, JRN-1, JRN-2)."""
import asyncio
import json
import sys
from email.utils import parsedate_to_datetime
from pathlib import Path

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity import routes as id_routes
from modules.identity.tests.support import MEASURE_DIR, H, app, email_ticket, ident  # noqa: F401
from modules.platform_api import budgets, builds
from modules.platform_api.budgets import BudgetMiddleware
from modules.platform_api.idempotency import IdempotencyMiddleware

A, S, ME, DEV = "/api/v1/auth", "/api/v1/auth/session", "/api/v1/auth/me", "/api/v1/auth/devices"
SHIPPED = builds.REGISTRY  # read before the autouse fixture swaps in the test registry
CUR, DEP, BLK = "1.2.0", "1.1.0", "1.0.5"  # a test registry: today's real one holds only 1.0.0 (current)
TEST_ROWS = (*builds._all(CUR, "current", builds.date(2028, 12, 31)),
             *builds._all(DEP, "deprecated", builds.date(2027, 3, 31), builds.date(2026, 12, 4)),
             *builds._all(BLK, "blocked", builds.date(2026, 12, 1), builds.date(2026, 9, 1)))


@pytest.fixture(autouse=True)
def _test_registry(monkeypatch):
    builds.validate(TEST_ROWS)
    monkeypatch.setattr(builds, "REGISTRY", TEST_ROWS)


def _run(fn):
    async def go():
        budgets.reset()
        stack = BudgetMiddleware(IdempotencyMiddleware(app()))
        t = httpx.ASGITransport(app=stack)
        async with httpx.AsyncClient(transport=t, base_url="http://t", headers=H) as setup, \
                httpx.AsyncClient(transport=t, base_url="http://t") as c:  # c: no default build headers
            c.setup = setup
            return await fn(c)
    return asyncio.run(go())


def v(version, platform=None, **extra):
    return {k: x for k, x in {"x-tribe-app-version": version, "x-tribe-platform": platform, **extra}.items() if x}


async def _session(c, sink, email, ip):
    t = await email_ticket(c.setup, sink, email, ip)
    r = await c.setup.post(S, json={"ticket": t["ticket"], "age_confirmed": True}, headers={**v(CUR), "x-forwarded-for": ip})
    assert r.status_code == 200, r.text
    return r.json()


def test_registry_is_valid_and_lookup_is_most_restrictive_without_platform(monkeypatch):
    real = SHIPPED
    builds.validate(real)
    assert {(b.version, b.stage) for b in real} == {("1.0.0", "current")}
    assert builds.lookup(CUR, "ios").stage == "current" and builds.lookup(DEP, None).stage == "deprecated"
    assert builds.lookup("7.7.7", "web") is None and builds.lookup(None, None) is None
    rows = (*builds.REGISTRY, builds.Build("web", "0.7.0", "supported", builds.date(2027, 1, 1)),
            builds.Build("ios", "0.7.0", "blocked", builds.date(2027, 1, 1)))
    monkeypatch.setattr(builds, "REGISTRY", rows)
    assert builds.lookup("0.7.0", None).stage == "blocked" and builds.lookup("0.7.0", "web").stage == "supported"
    with pytest.raises(ValueError):
        builds.validate((*builds.REGISTRY, builds.Build("ios", "2.0.0", "current", builds.date(2028, 1, 1))))


def test_jrn1_current_deprecated_blocked_unknown_missing(ident):  # noqa: F811
    _db, sink, _ = ident

    async def f(c):
        s = await _session(c, sink, "t12-jrn1@example.com", "9.7.1.1")
        auth = {"authorization": f"Bearer {s['access_token']}"}
        out = {}
        for name, h in (("current", v(CUR, "ios")), ("deprecated", v(DEP, "android")), ("blocked", v(BLK, "ios")),
                        ("unknown", v("4.2.0", "ios")), ("missing", {})):
            me = await c.get(ME, headers={**auth, **h})
            rename = await c.patch(f"{DEV}/{s['session_id']}", json={"label": name}, headers={**auth, **h})
            flags = await c.get(DEV, headers={**auth, **h})  # another read
            out[name] = (me, rename, flags)
        other = await _session(c, sink, "t12-jrn1@example.com", "9.7.1.2")
        bh = {"authorization": f"Bearer {s['access_token']}", **v(BLK, "ios")}
        end = await c.delete(f"{DEV}/{other['session_id']}", headers=bh)  # account security on a blocked build
        out_ = await c.post(f"{A}/signout", headers=bh)
        return out, end, out_
    out, end, signout = _run(f)
    for name in ("current", "unknown", "deprecated"):
        me, rename, _ = out[name]
        assert me.status_code == 200 and rename.status_code == 200, (name, rename.text)
    me, rename, _ = out["missing"]  # as today: no version is below the flag floor, so identity is off (one 404)
    assert me.status_code == rename.status_code == 404 and rename.json()["status"] == 404
    for name in ("current", "unknown", "missing"):
        assert "deprecation" not in out[name][0].headers and "sunset" not in out[name][0].headers
    me = out["deprecated"][0]
    assert me.headers["deprecation"] == "@1796342400"  # 2026-12-04
    assert parsedate_to_datetime(me.headers["sunset"]).year == 2027
    me, rename, flags = out["blocked"]
    assert me.status_code == 200 and flags.status_code == 200  # reads are served (Profile, Devices list)
    assert rename.status_code == 426 and rename.json()["code"] == "upgrade_required"
    assert rename.headers["content-type"] == "application/problem+json" and "deprecation" in me.headers
    assert end.status_code == 200 and signout.status_code == 200  # never blocked
    assert builds.COUNTS[("ios", "4.2.x")] >= 3 and builds.COUNTS[("unknown", "missing")] >= 3


def test_jrn2_old_payload_shapes_typed_4xx_or_426_never_500_nothing_written(ident):  # noqa: F811
    _db, sink, _ = ident

    async def f(c):
        s = await _session(c, sink, "t12-jrn2@example.com", "9.7.2.1")
        auth = {"authorization": f"Bearer {s['access_token']}"}
        d = id_routes.db()
        before = await d.identity_sessions.find_one({"_id": s["session_id"]}, {"_id": 0, "label": 1})
        shapes = [  # what an older client might have sent
            ("PATCH", f"{DEV}/{s['session_id']}", {"name": "Old phone"}),
            ("PATCH", f"{DEV}/{s['session_id']}", {"label": 7}),
            ("PATCH", f"{DEV}/{s['session_id']}", "not json"),
            ("POST", S, {"ticket": "x" * 32, "confirm_age": True}),
            ("POST", f"{A}/email/verify", {"email": "t12-jrn2@example.com", "otp": "123456"}),
            ("POST", f"{A}/methods/email/request", {"address": "t12-b@example.com"}),
            ("DELETE", f"{A}/methods/not-a-method", None),
        ]
        out = []
        for build in (CUR, DEP, None, BLK):
            for method, path, body in shapes:
                kw = {"content": body} if isinstance(body, str) else ({"json": body} if body is not None else {})
                r = await c.request(method, path, headers={**auth, **(v(build, "android") if build else {})}, **kw)
                out.append((build, method, path, r.status_code, r.headers.get("content-type", "")))
        after = await d.identity_sessions.find_one({"_id": s["session_id"]}, {"_id": 0, "label": 1})
        accounts = await d.identity_accounts.count_documents({})
        return out, before, after, accounts
    out, before, after, _accounts = _run(f)
    assert all(400 <= st < 500 for *_, st, _ in out), [x for x in out if not 400 <= x[3] < 500]
    assert all(st == 426 for b, m, _, st, _ in out if b == BLK and m != "DELETE")  # the blocked build: upgrade
    assert before == after  # nothing partly written
    (MEASURE_DIR / "t12_jrn2.json").write_text(json.dumps({"requests": len(out), "statuses": sorted({x[3] for x in out}),
                                                           "server_errors": sum(x[3] >= 500 for x in out),
                                                           "session_unchanged": before == after}))
