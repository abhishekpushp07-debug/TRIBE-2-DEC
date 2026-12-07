"""JRN-13/15: nothing else changed."""
import httpx
from dotenv import dotenv_values

from modules.platform_config.origins import origin_of

B = "http://localhost:8001"
H = {"x-tribe-app-version": "1.0.0"}


def test_core_routes_and_digest():
    c = httpx.Client(base_url=B, timeout=20)
    assert c.get("/api/").status_code == 200
    r = c.get("/api/v1/release")
    assert r.status_code == 200
    import re
    assert re.fullmatch(r"sha256:[0-9a-f]{64}", r.json()["routes_digest"]), r.text[:300]
    assert c.get("/api/openapi.json").status_code == 200 and c.get("/api/docs").status_code == 200
    f = c.get("/api/v1/flags").json()
    assert f["signed"] is True and f["alg"] == "Ed25519" and f["kid"] == "preview-1"


def test_cors():
    c = httpx.Client(base_url=B, timeout=20)
    for o in [origin_of(dotenv_values("/app/mobile/.env")["EXPO_PACKAGER_PROXY_URL"]), origin_of(dotenv_values("/app/frontend/.env")["REACT_APP_BACKEND_URL"])]:  # from the env (D-103)
        r = c.options("/api/v1/release", headers={"Origin": o, "Access-Control-Request-Method": "GET"})
        assert r.headers.get("access-control-allow-origin") == o and r.headers.get("access-control-allow-credentials") == "true", dict(r.headers)
    r = c.options("/api/v1/release", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"})
    assert "access-control-allow-origin" not in r.headers


def test_identity_on_shapes():
    c = httpx.Client(base_url=B, timeout=20)
    r = c.post("/api/v1/auth/email/request", content=b"{bad", headers={**H, "content-type": "application/json"})
    assert r.status_code == 422, r.text[:200]
    r = c.get("/api/v1/auth/me", headers=H)
    assert r.status_code == 401 and r.headers["content-type"].startswith("application/problem+json"), r.text[:200]


def test_export_preview():
    c = httpx.Client(timeout=30, follow_redirects=False)
    r = c.get(f"{origin_of(dotenv_values('/app/frontend/.env')['REACT_APP_BACKEND_URL'])}/api/v1/export")
    assert r.status_code in (301, 302, 307, 308) and r.headers["location"].endswith("/api/v1/export/"), (r.status_code, dict(r.headers))
    r2 = c.get(f"{origin_of(dotenv_values('/app/frontend/.env')['REACT_APP_BACKEND_URL'])}/api/v1/export/")
    assert r2.status_code == 200 and "download" in r2.text.lower(), r2.text[:200]
