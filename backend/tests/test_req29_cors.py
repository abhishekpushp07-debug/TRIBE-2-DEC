"""REQ-29: one canonical credentialed-origin allowlist, never "*"; CORS and the identity check share it."""
import sys
from pathlib import Path

import httpx
import pytest
from dotenv import dotenv_values

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.platform_config import origins  # noqa: E402

PROD = ["https://billpe.ai", "https://www.billpe.ai", "https://tribe-campus.emergent.host"]
MOBILE = dotenv_values(BACKEND.parent / "mobile" / ".env")
PUB = MOBILE["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
EXPO_ORIGIN = origins.origin_of(MOBILE["EXPO_PACKAGER_PROXY_URL"])


@pytest.mark.parametrize("app_url", ["https://billpe.ai", "https://tribe-campus.emergent.host", "", None])
def test_production_and_unknown_get_exactly_the_production_origins(monkeypatch, app_url):
    if app_url is None:
        monkeypatch.delenv("APP_URL", raising=False)
    else:
        monkeypatch.setenv("APP_URL", app_url)
    assert list(origins.allowed_origins()) == PROD


def test_preview_adds_its_backend_and_expo_origins_from_their_canonical_sources(monkeypatch):
    monkeypatch.setenv("APP_URL", "https://x--1.preview.example.invalid/")
    got = origins.allowed_origins()
    assert list(got[:3]) == PROD and "https://x--1.preview.example.invalid" in got and EXPO_ORIGIN in got
    assert origins.origin_of(PUB) in got and len(got) == 6 and not any("*" in o for o in got)


def test_origin_of_refuses_wildcards_and_plain_http():
    assert origins.origin_of("https://*.example.invalid") is None
    assert origins.origin_of("http://billpe.ai") is None and origins.origin_of("*") is None
    assert origins.origin_of("https://Billpe.AI/path?q=1") == "https://billpe.ai"


def test_server_cors_uses_the_allowlist_and_no_wildcard():
    import server
    from starlette.middleware.cors import CORSMiddleware
    (cors,) = [m for m in server.app.user_middleware if m.cls is CORSMiddleware]
    kw = cors.kwargs
    assert kw["allow_credentials"] is True and "*" not in kw["allow_origins"]
    assert set(PROD) <= set(kw["allow_origins"])
    assert kw["expose_headers"] == ["Retry-After", "Idempotent-Replayed", "Deprecation", "Sunset"]  # T12-R1
    assert kw["allow_methods"] == ["*"] and kw["allow_headers"] == ["*"]


def test_identity_origin_check_reads_the_same_allowlist(monkeypatch):
    from modules.identity import actor
    monkeypatch.setenv("APP_URL", "https://billpe.ai")

    class R:
        def __init__(self, o):
            self.headers = {"origin": o} if o else {}
    assert actor.origin_ok(R("https://www.billpe.ai")) and actor.origin_ok(R(None))
    assert not actor.origin_ok(R("https://evil.example.invalid")) and not actor.origin_ok(R(EXPO_ORIGIN))


@pytest.mark.parametrize("origin,allowed", [(EXPO_ORIGIN, True), (origins.origin_of(PUB), True),
                                             ("https://evil.example.invalid", False), ("null", False)])
def test_live_preview_preflight_and_simple_requests(origin, allowed):
    """The running preview backend: the Expo web app and the backend host's own pages (the React frontend) get
    credentialed CORS; anything else gets no allow-origin header, so the browser blocks it."""
    pre = httpx.options(f"{PUB}/api/v1/auth/email/request", timeout=20, headers={
        "origin": origin, "access-control-request-method": "POST",
        "access-control-request-headers": "content-type,x-tribe-app-version,x-csrf-token"})
    get = httpx.get(f"{PUB}/api/v1/release", headers={"origin": origin}, timeout=20)
    for r in (pre, get):
        acao = r.headers.get("access-control-allow-origin")
        assert acao != "*", r.headers
        if allowed:
            assert acao == origin and r.headers.get("access-control-allow-credentials") == "true", (r.status_code, r.headers)
        else:
            assert acao is None, r.headers
    exposed = {h.strip().lower() for h in get.headers.get("access-control-expose-headers", "").split(",") if h.strip()}
    if allowed:  # T12-R1: an actual cross-origin response lists all 4 protocol headers
        assert exposed == {"retry-after", "idempotent-replayed", "deprecation", "sunset"}, get.headers
    # A foreign origin: Starlette still lists the exposed names, but without an allow-origin header (asserted above)
    # the browser hands that response to no script, so nothing is readable cross-origin.
