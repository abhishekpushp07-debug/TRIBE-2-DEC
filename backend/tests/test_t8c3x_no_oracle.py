"""Tribe 8 carry-over C3 (T8-C3x): no route oracle, part 2 (REQ-35-38, JRN-14, JRN-15).

- REQ-35: under /api a path that differs from a route only by a trailing slash answers the canonical 404, never 307.
- REQ-36: the preview-only export redirect /api/v1/export -> /api/v1/export/ stays (decision 0003).
- REQ-37: a flag-off route answers the canonical 404 before its body is read or validated.
- REQ-38: a flag-on route keeps 422 for a malformed body.
The Q-6 probe with the slash and malformed-body variants lives in test_t8c2_one_404.py.
"""
import asyncio
import json
import sys
from pathlib import Path

import httpx
from fastapi import Depends, FastAPI
from pydantic import BaseModel

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.identity.tests.support import H, app as identity_app, ident  # noqa: E402,F401
from tests.not_here import NONEXISTENT, PROBLEM, canonical, shape  # noqa: E402

BAD = {"content": b"{bad", "headers": {"content-type": "application/json"}}
PREVIEW_PUBLIC = "tribe-campus--4ho1yjy0.preview.emergentagent.com"  # the shape of a preview host, as test_no_slash uses


def calls(app, *reqs, base_url="http://t2.invalid"):
    async def go():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=base_url,
                                     follow_redirects=False) as c:
            return [await c.request(m, p, **kw) for m, p, kw in reqs]
    return asyncio.run(go())


def server_app():
    import server  # noqa: PLC0415
    return server.app


# ---------------------------------------------------------------- JRN-14 / REQ-35
def test_trailing_slash_is_canonical_not_307():
    paths = ("/api/v1/auth/me/", "/api/v1/release/", "/api/v1/flags/", "/api/status/", "/api/docs/",
             "/api/v1/integrations/aitools-link/", "/api")
    ref, *rs = calls(server_app(), ("GET", NONEXISTENT + "/", {}), *[("GET", p, {}) for p in paths])
    for p, r in zip(paths, rs):
        assert r.status_code == 404 and "location" not in r.headers, (p, r.status_code)
        assert r.json() == canonical(p) and shape(r, strict=True) == shape(ref, strict=True), p


def test_served_routes_still_served_without_the_slash_variant():
    root, release = calls(server_app(), ("GET", "/api/", {}), ("GET", "/api/v1/release", {}))
    assert (root.status_code, root.json()) == (200, {"message": "Hello World"}) and release.status_code == 200


# ---------------------------------------------------------------- JRN-14 / REQ-37
def test_malformed_body_to_flag_off_routes_is_canonical_not_422():
    paths = ("/api/v1/auth/email/request", "/api/v1/auth/email/verify", "/api/v1/auth/google/exchange",
             "/api/v1/auth/session", "/api/v1/auth/refresh", "/api/v1/auth/signout", "/api/v1/flags/test/guarded")
    ref, *rs = calls(server_app(), ("POST", NONEXISTENT, BAD), *[("POST", p, BAD) for p in paths])
    for p, r in zip(paths, rs):
        assert r.status_code == 404 and r.headers["content-type"] == PROBLEM, (p, r.status_code, r.text[:80])
        assert r.json() == canonical(p) and shape(r, strict=True) == shape(ref, strict=True), p


def test_flag_off_route_never_reads_the_body():
    """Raw ASGI: when the flag is off, FlagRoute answers without a single `receive` call."""
    from modules.platform_flags import guard

    class In(BaseModel):
        x: int

    a = FastAPI()
    a.router.route_class = guard.FlagRoute

    @a.post("/api/v1/c3-probe", dependencies=[Depends(guard.require_flag("platform.flag_probe"))])
    async def probe(body: In):
        return {"ok": body.x}

    async def go():
        received, sent = [], []

        async def receive():
            received.append(1)
            return {"type": "http.request", "body": b"{bad", "more_body": False}

        async def send(msg):
            sent.append(msg)
        scope = {"type": "http", "method": "POST", "path": "/api/v1/c3-probe", "raw_path": b"/api/v1/c3-probe",
                 "query_string": b"", "headers": [(b"content-type", b"application/json")], "http_version": "1.1",
                 "scheme": "http", "server": ("t", 80), "client": ("127.0.0.1", 1), "root_path": "",
                 "app": a}
        await a(scope, receive, send)
        return received, sent
    from modules.platform_flags import store
    store.reset_cache()
    received, sent = asyncio.run(go())
    start = next(m for m in sent if m["type"] == "http.response.start")
    body = b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body")
    assert start["status"] == 404 and json.loads(body) == canonical("/api/v1/c3-probe")
    assert received == [], "the body was read before the flag answered"


# ---------------------------------------------------------------- JRN-15 / REQ-38, REQ-36
def test_flag_on_route_keeps_422_for_malformed_body(ident):
    """Identity flags on (preview rules in the worker database, app version sent): broken JSON is still 422."""
    db, sink, _ = ident
    a = identity_app()
    on, off, valid_missing = calls(a, ("POST", "/api/v1/auth/email/request", {**BAD, "headers": {**BAD["headers"], **H}}),
                                   ("POST", "/api/v1/auth/email/request", BAD),
                                   ("POST", "/api/v1/auth/session", {"json": {}, "headers": H}))
    assert on.status_code == 422 and on.headers["content-type"] == "application/json"
    assert [(e["type"], e["loc"]) for e in on.json()["detail"]] == [("json_invalid", ["body", 1])]
    assert off.status_code == 404 and off.json() == canonical("/api/v1/auth/email/request")  # no app version: off
    assert valid_missing.status_code == 422 and valid_missing.json()["detail"][0]["loc"] == ["body", "ticket"]
    assert sink == [] and db.identity_accounts.count_documents({}) == 0


def test_export_no_slash_still_redirects_on_preview_only():
    preview = {"headers": {"host": PREVIEW_PUBLIC}}
    redirect, page, off = calls(server_app(), ("GET", "/api/v1/export", preview), ("GET", "/api/v1/export/", preview),
                                ("GET", "/api/v1/export", {"headers": {"host": "billpe.ai"}}))
    assert redirect.status_code == 307 and redirect.headers["location"] == "/api/v1/export/"
    assert page.status_code == 200 and "Tribe: skills &amp; plan bundle" in page.text
    assert off.status_code == 404 and off.json() == canonical("/api/v1/export") and "location" not in off.headers
