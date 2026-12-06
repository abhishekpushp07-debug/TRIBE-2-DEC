"""Tribe 8 carry-over C2: one 404 shape (REQ-31-34, JRN-12, JRN-13 in-process lines, Q-6, D-33).

Under /api, an unknown path, a wrong method (was 405), HEAD on a GET route and a plain handler 404 all answer the
canonical RFC 9457 404 of a flag-off route (platform_flags.guard.problem_404). Every other status keeps FastAPI's
default. The real app runs in-process over httpx's ASGI transport: one event loop, no startup jobs, flags read only.
"""
import asyncio
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import httpx
import pytest
from starlette.exceptions import HTTPException
from starlette.requests import Request

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from tests.not_here import NONEXISTENT, PROBLEM, canonical, shape  # noqa: E402

METHODS = ("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD")
# (method, path) pairs that are served on purpose with the flags off; every other /api pair must look nonexistent.
SERVED = {("GET", "/api/"), ("GET", "/api/status"), ("POST", "/api/status"), ("GET", "/api/v1/flags"),
          ("GET", "/api/v1/flags/test/safety"), ("GET", "/api/v1/release"), ("GET", "/api/v1/probe/facts"),
          ("GET", "/api/v1/integrations/refs/{provider}/{ref_id}"), ("GET", "/api/openapi.json"),
          ("GET", "/api/docs"),
          ("POST", "/api/v1/reports"), ("GET", "/api/v1/reports/mine"),  # T19 P1a: `safety.reporting` is always on (no route flag)
          ("GET", "/api/v1/safety/notices/mine"), ("POST", "/api/v1/safety/appeals")}  # T20 P2a2-1: a member's notices and appeals, never flag-guarded


def server_app():
    import server  # noqa: PLC0415  the real app and its handler registration
    return server.app


def calls(*reqs):
    """Run (method, path[, headers]) requests against the real app on one loop; returns the responses."""
    async def go():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server_app()), base_url="http://t2.invalid",
                                     follow_redirects=False) as c:
            return [await c.request(r[0], r[1], headers=r[2] if len(r) > 2 else None) for r in reqs]
    return asyncio.run(go())


def assert_canonical(r, path, head=False):
    assert r.status_code == 404, (path, r.status_code)
    assert r.headers["content-type"] == PROBLEM and r.headers.get("cache-control") == "no-store", path
    assert "allow" not in r.headers, path  # a 405's Allow header would name the route's methods
    if not head:
        assert r.json() == canonical(path), r.text


# ---------------------------------------------------------------- JRN-12
def test_unknown_path_is_canonical():
    for p in (NONEXISTENT, "/api/nope", "/api/v1/auth/nope", "/api/v1/flags/test/nope"):
        (r,) = calls(("GET", p))
        assert_canonical(r, p)


def test_flag_off_route_is_canonical_and_identical_to_unknown():
    paths = ("/api/v1/integrations/aitools-link", "/api/v1/auth/me", "/api/v1/flags/test/guarded")
    rs = calls(("GET", NONEXISTENT), *[("GET", p) for p in paths])
    for p, r in zip(paths, rs[1:]):
        assert_canonical(r, p)
        assert shape(r, strict=True) == shape(rs[0], strict=True)


def test_wrong_method_is_canonical_not_405():
    pairs = (("POST", "/api/v1/release"), ("POST", "/api/v1/auth/me"), ("PUT", "/api/"), ("DELETE", "/api/status"),
             ("GET", "/api/v1/auth/signout"), ("PATCH", "/api/openapi.json"))
    for (m, p), r in zip(pairs, calls(*pairs)):
        assert_canonical(r, p)


def test_head_on_get_route_is_canonical():
    pairs = (("HEAD", "/api/v1/release"), ("HEAD", "/api/"), ("HEAD", NONEXISTENT))
    rs = calls(*pairs)
    for (m, p), r in zip(pairs, rs):
        assert_canonical(r, p, head=True)
    assert len({(r.status_code, r.headers["content-type"]) for r in rs}) == 1


def test_plain_handler_404_is_canonical():
    # Real handlers that raise HTTPException(404): the export page off preview hosts, the probe without a token.
    pairs = (("GET", "/api/v1/export/"), ("GET", "/api/v1/export/files/MANIFEST.md"), ("GET", "/api/v1/probe/ping"),
             ("POST", "/api/v1/probe/facts"))
    for (m, p), r in zip(pairs, calls(*pairs)):
        assert_canonical(r, p)


# ---------------------------------------------------------------- JRN-13 / REQ-34, in-process
def test_served_routes_unchanged():
    root, release, spec, docs = calls(("GET", "/api/"), ("GET", "/api/v1/release"), ("GET", "/api/openapi.json"),
                                      ("GET", "/api/docs"))
    assert (root.status_code, root.json()) == (200, {"message": "Hello World"})
    assert release.status_code == 200 and release.json()["routes_digest"].startswith("sha256:")
    assert spec.status_code == 200 and spec.json() == server_app().openapi()
    assert docs.status_code == 200 and "swagger" in docs.text.lower()


def test_route_table_digest_unchanged_by_the_handler():
    from modules.platform_release import info
    app = server_app()
    assert info.route_digest(app) == calls(("GET", "/api/v1/release"))[0].json()["routes_digest"]
    assert not any(getattr(r, "name", "") == "api_not_here" for r in app.routes)  # a handler, never a route


def test_validation_422_is_rfc9457_with_errors():  # Tribe 12 REQ-9 replaces FastAPI's {"detail": [...]}
    async def go():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server_app()), base_url="http://t2.invalid") as c:
            return await c.post("/api/status", json={})
    r = asyncio.run(go())
    assert r.status_code == 422 and r.headers["content-type"] == "application/problem+json"
    b = r.json()
    assert b["code"] == "validation_failed" and b["errors"][0]["field"] == "client_name" and "detail" not in b


@pytest.mark.parametrize("status", [400, 401, 403, 409, 422, 429, 500, 503])
def test_every_other_api_status_is_a_problem(status):  # Tribe 12 REQ-9 (was: FastAPI's default {"detail"})
    import server  # noqa: PLC0415
    req = Request({"type": "http", "method": "GET", "path": "/api/v1/release", "headers": [], "query_string": b""})
    exc = HTTPException(status, detail="synthetic", headers={"x-synthetic": "1"})

    got = asyncio.run(server.api_not_here(req, exc))
    assert got.status_code == status and got.headers["content-type"] == "application/problem+json"
    assert json.loads(got.body) == {"type": "about:blank", "title": "synthetic", "status": status}
    assert got.headers["x-synthetic"] == "1"


def test_outside_api_keeps_fastapi_default():
    r, m = calls(("GET", "/not-api/nope"), ("POST", "/openapi.json"))
    assert (r.status_code, r.json()) == (404, {"detail": "Not Found"})
    assert (m.status_code, m.json()) == (405, {"detail": "Method Not Allowed"})


def test_cors_preflight_unchanged():
    h = {"origin": "https://billpe.ai", "access-control-request-method": "POST",
         "access-control-request-headers": "content-type"}
    for p in ("/api/v1/auth/email/request", NONEXISTENT):
        (r,) = calls(("OPTIONS", p, h))
        assert r.status_code == 200 and r.headers["access-control-allow-origin"] == "https://billpe.ai", p
        assert r.headers["access-control-allow-credentials"] == "true"


# ---------------------------------------------------------------- Q-6 route oracle
def test_q6_route_table_probe_has_zero_differences():
    from fastapi.routing import APIRoute, APIWebSocketRoute
    from modules.platform_flags import store
    from modules.platform_flags.evaluate import Context, evaluate
    from modules.platform_flags.guard import environment

    app = server_app()
    table = [r for r in app.routes if isinstance(r, (APIRoute, APIWebSocketRoute)) and r.path.startswith("/api")]
    pairs = sorted({(m, r.path) for r in table for m in METHODS} - SERVED)
    assert SERVED <= {(m, r.path) for r in table for m in getattr(r, "methods", ())}, "stale SERVED entry"

    concrete = lambda p: re.sub(r"\{[^}]+\}", "x", p)  # noqa: E731
    toggle = lambda p: p[:-1] if p.endswith("/") else p + "/"  # noqa: E731  C3: differs only by a trailing slash
    bad = {"content": b"{bad", "headers": {"content-type": "application/json"}}  # C3: malformed JSON body
    every = sorted({(m, r.path) for r in table for m in METHODS})  # with the slash toggled, nothing is served

    async def go():
        snap = await store.snapshot()  # the preconditions, read with the same store the guard uses
        off = Context(environment=environment(), campus=None, app_version=None, account=None)
        flags = {k: evaluate(k, off, snap, datetime.now(timezone.utc))
                 for k in ("identity.email_otp", "identity.google", "aitools.link", "platform.flag_probe")}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t2.invalid",
                                     follow_redirects=False) as c:
            ref = {m: await c.request(m, NONEXISTENT) for m in METHODS}
            got = {("plain", m, p): (m, await c.request(m, concrete(p))) for m, p in pairs}
            got |= {("slash", m, p): (m, await c.request(m, toggle(concrete(p)))) for m, p in every}
            got |= {("malformed", m, p): (m + "+bad", await c.request(m, concrete(p), **bad)) for m, p in pairs}
            ref |= {m + "+bad": await c.request(m, NONEXISTENT, **bad) for m in METHODS}
        return flags, ref, got

    flags, ref, got = asyncio.run(go())
    assert not any(flags.values()), flags
    diffs = [k for k, (rk, r) in got.items() if shape(r) != shape(ref[rk])]
    strict = [k for k, (rk, r) in got.items() if shape(r, strict=True) != shape(ref[rk], strict=True)]
    count = {v: sum(k[0] == v for k in got) for v in ("plain", "slash", "malformed")}
    print(f"\nQ-6: {len(got)} probes {count} over {len(table)} /api routes x {len(METHODS)} methods "
          f"({len(SERVED)} served pairs excluded from plain/malformed): {len(diffs)} differences; strict "
          f"(instance key kept): {len(strict)}")  # visible with -s -n 0; the evidence run uses it
    assert diffs == [] and strict == [], (diffs, strict)


# ---------------------------------------------------------------- D-33 ruling 2: the rehearsal's "route gone" step
def test_rehearsal_route_gone_is_proved_by_the_digest_not_the_shape():
    """A flag-off dummy route and a gone one now answer the same 404, so only the route table can tell them apart."""
    import types
    from fastapi import APIRouter, FastAPI
    from modules.platform_release import info, rehearsal

    dummy = types.ModuleType("t8c2_dummy_pocket")
    exec(compile(rehearsal.DUMMY_SRC, "<dummy_pocket>", "exec"), dummy.__dict__)

    def build(with_dummy):
        import server  # noqa: PLC0415
        a, r = FastAPI(), APIRouter(prefix="/api/v1/release")
        if with_dummy:
            r.include_router(dummy.router)
        a.include_router(r)
        a.add_exception_handler(HTTPException, server.api_not_here)
        return a

    before, served, after = build(False), build(True), build(False)
    assert info.route_digest(before) == info.route_digest(after) != info.route_digest(served)

    async def get(a):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://t2.invalid") as c:
            return await c.get(rehearsal.PATH)
    off, gone = asyncio.run(get(served)), asyncio.run(get(after))  # flag platform.flag_probe is off by default
    assert shape(off, strict=True) == shape(gone, strict=True) and off.json() == canonical(rehearsal.PATH)
    src = Path(rehearsal.__file__).read_text()
    step = src[src.index('step("reverted code served (route gone)"'):].splitlines()[0]
    assert "routes_digest() == digest_before" in step and "is_problem_404" not in step
