"""JRN-12/14, Q-6: one canonical 404 under /api, no route oracle (independent probe)."""
import sys
import httpx

sys.path.insert(0, "/app/backend")
from tests.harness.added_routes import ADDED_ROUTES  # noqa: E402

B = "http://localhost:8001"
# real, enabled (path, method) pairs answered by design with no identity header (plain variant only)
LIVE = {("/api/", "GET"), ("/api/status", "GET"), ("/api/status", "POST"), ("/api/v1/flags", "GET"),
        ("/api/v1/release", "GET"), ("/api/openapi.json", "GET"), ("/api/docs", "GET"),
        ("/api/v1/probe/facts", "GET"), ("/api/v1/integrations/refs/{provider}/{ref_id}", "GET"),
        ("/api/v1/flags/test/safety", "GET"),
        ("/api/v1/reports", "POST"), ("/api/v1/reports/mine", "GET"),  # T19 P1a: reporting is always on (401 signed out)
        ("/api/v1/safety/notices/mine", "GET"), ("/api/v1/safety/appeals", "POST")}  # T20 P2a2-1: never flag-guarded


def canon(r, path):
    return r.status_code == 404 and r.headers.get("content-type", "").startswith("application/problem+json") and (
        r.request.method == "HEAD" or r.json() == {"type": "about:blank", "title": "Not Found", "status": 404, "instance": path})


def test_route_table_probe_zero_differences():
    c = httpx.Client(base_url=B, timeout=20, follow_redirects=False)
    paths = {p: {m.upper() for m in v} for p, v in c.get("/api/openapi.json").json()["paths"].items()}
    for a in ADDED_ROUTES:
        paths.setdefault(a.path, set()).update(a.methods)
    paths["/api/v1/__nonexistent__"] = set()
    paths["/api/v1/integrations/webhooks/nosuchprov"] = set()
    ref = c.get("/api/v1/__nonexistent__")
    assert canon(ref, "/api/v1/__nonexistent__"), ref.text
    diffs, n = [], 0
    for p in paths:
        cp = p.replace("{name}", "x.zip").replace("{provider}", "nosuch").replace("{ref_id}", "r1")
        for m in ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"]:
            for v in ["plain", "slash", "badjson"]:
                if v == "badjson" and m in ("GET", "HEAD"):
                    continue
                if v != "slash" and (p, m) in LIVE:
                    continue
                u = cp if v != "slash" else (cp.rstrip("/") if cp.endswith("/") else cp + "/")
                kw = dict(content=b"{bad", headers={"content-type": "application/json"}) if v == "badjson" else {}
                r = c.request(m, u, **kw)
                n += 1
                if not canon(r, u) or "detail" in r.text:
                    diffs.append((m, u, v, r.status_code, r.text[:60]))
    assert n > 400 and not diffs, (n, diffs)


def test_named_examples():
    c = httpx.Client(base_url=B, timeout=20)
    for m, u in [("GET", "/api/v1/auth/me"), ("GET", "/api/v1/integrations/aitools-link"), ("POST", "/api/v1/auth/email/request"),
                 ("POST", "/api/v1/release"), ("POST", "/api/v1/auth/me"), ("HEAD", "/api/v1/release"), ("DELETE", "/api/v1/flags"),
                 ("POST", "/api/v1/integrations/webhooks/nosuch")]:
        r = c.request(m, u)
        assert canon(r, u), (m, u, r.status_code, r.text[:80])
