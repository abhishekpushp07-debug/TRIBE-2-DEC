"""T12-R1: real cross-origin responses expose Retry-After, Idempotent-Replayed, Deprecation, Sunset; foreign origin no ACAO."""
import httpx

EXPO = "https://mytribe-app--7gr1cjom.expo.preview.emergentagent.com"
WANT = {"retry-after", "idempotent-replayed", "deprecation", "sunset"}


def test_expose_headers_and_foreign_origin():
    with httpx.Client(timeout=15) as c:
        for path in ("/api/v1/flags", "/api/v1/auth/me", "/api/v1/tscheck-nope"):
            r = c.get("http://localhost:8001" + path, headers={"Origin": EXPO, "x-tribe-app-version": "1.0.0"})
            assert r.headers.get("access-control-allow-origin") == EXPO, (path, r.headers)
            exp = {h.strip().lower() for h in r.headers.get("access-control-expose-headers", "").split(",")}
            assert WANT <= exp, (path, exp)
            f = c.get("http://localhost:8001" + path, headers={"Origin": "https://evil.example.com"})
            assert "access-control-allow-origin" not in f.headers, (path, f.headers)
