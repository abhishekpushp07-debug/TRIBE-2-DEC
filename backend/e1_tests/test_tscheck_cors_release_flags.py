import base64
import json
import re
import subprocess

import httpx
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from dotenv import dotenv_values

from conftest import API
from modules.platform_config.origins import origin_of

ALLOWED = [origin_of(dotenv_values("/app/frontend/.env")["REACT_APP_BACKEND_URL"]),  # from the env (D-103)
           origin_of(dotenv_values("/app/mobile/.env")["EXPO_PACKAGER_PROXY_URL"])]
DENIED = ["https://evil.example", "https://tribe-campus--4ho1yjy0.expo.preview.emergentagent.com"]
PATHS = ["/release", "/flags", "/auth/me", "/auth/signout"]


def _pre(c, path, origin):
    return c.options(f"{API}{path}", headers={"Origin": origin, "Access-Control-Request-Method": "POST",
                                               "Access-Control-Request-Headers": "content-type,x-tribe-app-version"})


def test_cors_allowlist():
    with httpx.Client(timeout=30) as c:
        for o in ALLOWED:
            for p in PATHS:
                for r in (_pre(c, p, o), c.get(f"{API}{p}", headers={"Origin": o, "x-tribe-app-version": "1.0.0"})):
                    assert r.headers.get("access-control-allow-origin") == o, (o, p, r.status_code)
                    assert r.headers.get("access-control-allow-credentials") == "true", (o, p)
        for o in DENIED:
            for p in PATHS:
                for r in (_pre(c, p, o), c.get(f"{API}{p}", headers={"Origin": o})):
                    assert "access-control-allow-origin" not in r.headers, (o, p)
        for r in (c.get(f"{API}/release"), c.get(f"{API}/release", headers={"Origin": "null"})):
            assert r.headers.get("access-control-allow-origin") != "*"


def test_release_and_flags_and_status_route():
    head = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd="/app", capture_output=True, text=True).stdout.strip()
    with httpx.Client(timeout=30) as c:
        r = c.get(f"{API}/release").json()
        assert re.fullmatch(r"T\d+-C\d+", r["manifest_id"]) and r["commit"] == head, r
        assert re.fullmatch(r"sha256:[0-9a-f]{64}", r["routes_digest"])
        assert set(r) <= {"commit", "manifest_id", "build_time", "routes_digest"}, set(r)
        f = c.get(f"{API}/flags", headers={"x-tribe-app-version": "1.0.0"}).json()
        assert f["signed"] is True and f["alg"] == "Ed25519" and f["kid"] == "preview-1"
        src = open("/app/mobile/src/flags/trusted_keys.ts").read()
        pub = re.search(r'"preview-1":\s*"([^"]+)"', src).group(1)
        sig_field = next(k for k in ("signature", "sig") if k in f)
        Ed25519PublicKey.from_public_bytes(base64.b64decode(pub)).verify(
            base64.b64decode(f[sig_field]) if not re.fullmatch(r"[0-9a-f]+", f[sig_field]) else bytes.fromhex(f[sig_field]),
            f["payload"].encode())
        assert json.loads(f["payload"])["flags"]["aitools.link"] is False
        s = c.get(f"{API}/integrations/status")
        assert s.status_code == 404
        assert s.headers.get("content-type", "").startswith("application/problem+json"), (s.headers.get("content-type"), s.text[:80])
