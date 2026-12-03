import re

import httpx

from conftest import API, PREVIEW_ORIGIN


def test_cors_allowlist():
    with httpx.Client(timeout=30) as c:
        foreign = c.options(f"{API}/release", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"})
        assert "access-control-allow-origin" not in foreign.headers
        g = c.get(f"{API}/release", headers={"Origin": "https://evil.example"})
        assert "access-control-allow-origin" not in g.headers
        ok = c.get(f"{API}/release", headers={"Origin": PREVIEW_ORIGIN})
        assert ok.headers.get("access-control-allow-origin") == PREVIEW_ORIGIN
        p = c.post(f"{API}/auth/signout", headers={"Origin": "https://evil.example", "x-tribe-transport": "cookie", "x-tribe-app-version": "1.0.0"},
                   cookies={"tribe_at": "x"})
        assert p.status_code in (401, 403), p.status_code


def test_release_and_flags():
    with httpx.Client(timeout=30) as c:
        r = c.get(f"{API}/release").json()
        assert r["manifest_id"] == "T8-C3"
        assert re.fullmatch(r"sha256:[0-9a-f]{64}", r["routes_digest"])
        f = c.get(f"{API}/flags").json()
        assert f["signed"] is True and f["kid"] == "preview-1"
