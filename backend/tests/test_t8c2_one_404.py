"""Tribe 8 carry-over C2: one 404 shape (REQ-31-34, JRN-12, JRN-13 in-process lines, Q-6, D-33).

Under /api, an unknown path, a wrong method (was 405), HEAD on a GET route and a plain handler 404 all answer the
canonical RFC 9457 404 of a flag-off route (platform_flags.guard.problem_404). Every other status keeps FastAPI's
default. The real app runs in-process over httpx's ASGI transport: one event loop, no startup jobs, flags read only.
"""
import asyncio
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import httpx
import pytest
from fastapi.exception_handlers import http_exception_handler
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
          ("GET", "/api/docs")}
# Measured residual outside the C2 boundary: integrations/webhooks.py answers its own problem 404 without `instance`,
# for every path under webhooks/ (the flag-guarded POST test.webhook route excepted, which is canonical).
_WH = "/api/v1/integrations/webhooks/"
STRICT_RESIDUAL = {(m, _WH + p) for m in ("GET", "POST", "PUT", "PATCH", "DELETE") for p in ("{provider}", "test.webhook")}
STRICT_RESIDUAL.discard(("POST", _WH + "test.webhook"))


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


def test_validation_422_keeps_fastapi_shape():
    async def go():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server_app()), base_url="http://t2.invalid") as c:
            return await c.post("/api/status", json={})
    r = asyncio.run(go())
    assert r.status_code == 422 and r.headers["content-type"] == "application/json"
    assert set(r.json()) == {"detail"} and r.json()["detail"][0]["loc"] == ["body", "client_name"]


@pytest.mark.parametrize("status", [400, 401, 403, 409, 422, 429, 500, 503])
def test_every_other_status_falls_through_to_fastapi_default(status):
    import server  # noqa: PLC0415
    req = Request({"type": "http", "method": "GET", "path": "/api/v1/release", "headers": [], "query_string": b""})
    exc = HTTPException(status, detail="synthetic", headers={"x-synthetic": "1"})

    async def both():
        return await server.api_not_here(req, exc), await http_exception_handler(req, exc)
    got, want = asyncio.run(both())
    assert (got.status_code, got.body, dict(got.headers)) == (want.status_code, want.body, dict(want.headers))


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

    async def go():
        snap = await store.snapshot()  # the preconditions, read with the same store the guard uses
        off = Context(environment=environment(), campus=None, app_version=None, account=None)
        flags = {k: evaluate(k, off, snap, datetime.now(timezone.utc))
                 for k in ("identity.email_otp", "identity.google", "aitools.link", "platform.flag_probe")}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t2.invalid",
                                     follow_redirects=False) as c:
            ref = {m: await c.request(m, NONEXISTENT) for m in METHODS}
            got = {(m, p): await c.request(m, re.sub(r"\{[^}]+\}", "x", p)) for m, p in pairs}
        return flags, ref, got

    flags, ref, got = asyncio.run(go())
    assert not any(flags.values()), flags
    diffs = [k for k, r in got.items() if shape(r) != shape(ref[k[0]])]
    strict = {k for k, r in got.items() if shape(r, strict=True) != shape(ref[k[0]], strict=True)}
    print(f"\nQ-6: {len(got)} probes over {len(table)} /api routes x {len(METHODS)} methods "
          f"({len(SERVED)} served pairs excluded): {len(diffs)} differences; strict (instance key kept): "
          f"{len(strict)} {sorted(strict)}")  # visible with -s; the evidence run uses it
    assert diffs == [], diffs
    assert strict == STRICT_RESIDUAL, sorted(strict ^ STRICT_RESIDUAL)
