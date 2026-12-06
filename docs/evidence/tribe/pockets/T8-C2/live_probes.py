"""T8-C2 live probes (JRN-12, JRN-13 API lines) against the preview backend named in mobile/.env.

Run: cd backend && python ../docs/evidence/tribe/pockets/T8-C2/live_probes.py
Output (stdout, JSON): one row per line with paths and labels only; no hosts, origins, tokens or emails.
Synthetic, read-only requests: no code is requested, no session is minted.
"""
import json
import sys
from pathlib import Path

import httpx
from dotenv import dotenv_values

REPO = Path(__file__).resolve().parents[5]
MOBILE = dotenv_values(REPO / "mobile" / ".env")
BASE = MOBILE["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
sys.path.insert(0, str(REPO / "backend"))
from modules.platform_config.origins import origin_of  # noqa: E402

ORIGINS = {"expo-web-origin": origin_of(MOBILE["EXPO_PACKAGER_PROXY_URL"]), "backend-origin": origin_of(BASE)}
DIGEST_BEFORE = "sha256:e598e79152c6d2453c842b49c7642e59d42f5fe30cfad5f75fabe2795de77880"  # measured pre-change
V = {"x-tribe-app-version": "1.0.0"}
PROBLEM = "application/problem+json"


def shape(r):
    body = r.json() if r.content else None
    if isinstance(body, dict) and "instance" in body:
        body = {**body, "instance": "<path>"}
    return r.status_code, r.headers.get("content-type"), body


rows = []


def row(line, ok, **facts):
    rows.append({"line": line, "pass": bool(ok), **facts})


with httpx.Client(base_url=BASE, timeout=20, follow_redirects=False) as c:
    ref = {m: c.request(m, "/api/v1/__nonexistent__") for m in ("GET", "POST", "HEAD")}
    canonical = {"type": "about:blank", "title": "Not Found", "status": 404, "instance": "/api/v1/__nonexistent__"}
    g = ref["GET"]
    row("JRN-12 unknown path", g.status_code == 404 and g.headers["content-type"] == PROBLEM and g.json() == canonical,
        status=g.status_code, content_type=g.headers["content-type"], body=g.json())
    for m, p, h in (("GET", "/api/v1/integrations/aitools-link", None), ("GET", "/api/v1/auth/me", None),
                    ("POST", "/api/v1/release", None), ("POST", "/api/v1/auth/me", None), ("HEAD", "/api/v1/release", None),
                    ("PUT", "/api/", None), ("DELETE", "/api/v1/flags", None), ("GET", "/api/v1/auth/signout", V),
                    ("GET", "/api/v1/probe/ping", None), ("GET", "/api/v1/integrations/webhooks/nope", None),
                    ("POST", "/api/v1/integrations/webhooks/nope", None)):
        r = c.request(m, p, headers=h)
        body = r.json() if r.content else None
        same = shape(r) == shape(ref.get(m) or c.request(m, "/api/v1/__nonexistent__"))
        exact = m == "HEAD" or body == {**canonical, "instance": p}
        row(f"JRN-12 {m} {p}", r.status_code == 404 and r.headers.get("content-type") == PROBLEM and same and exact
            and "allow" not in r.headers and "detail" not in (body or {}),
            status=r.status_code, content_type=r.headers.get("content-type"), body=body, same_as_unknown=same)

    for p in ("/api/", "/api/v1/release", "/api/openapi.json", "/api/docs"):
        r = c.get(p)
        facts = {"status": r.status_code}
        ok = r.status_code == 200
        if p == "/api/":
            ok = ok and r.json() == {"message": "Hello World"}
        if p == "/api/v1/release":
            facts["routes_digest_unchanged"] = r.json()["routes_digest"] == DIGEST_BEFORE
            ok = ok and facts["routes_digest_unchanged"]
        row(f"JRN-13 GET {p}", ok, **facts)
    for label, o in ORIGINS.items():
        r = c.options("/api/v1/auth/email/request", headers={"origin": o, "access-control-request-method": "POST",
                                                              "access-control-request-headers": "content-type,x-tribe-app-version,x-csrf-token"})
        row(f"JRN-13 CORS preflight from {label}", r.status_code == 200 and r.headers.get("access-control-allow-origin") == o
            and r.headers.get("access-control-allow-credentials") == "true", status=r.status_code,
            echoed=r.headers.get("access-control-allow-origin") == o)
    r = c.get("/api/v1/auth/me", headers=V)
    row("JRN-13 401 shape (GET /api/v1/auth/me, signed out)", r.status_code == 401 and r.headers["content-type"] == PROBLEM
        and r.json() == {"type": "about:blank", "title": "Your session has ended. Sign in again.", "status": 401},
        status=r.status_code, body=r.json())
    r = c.post("/api/v1/auth/email/request", headers=V, json={})
    row("JRN-13 422 shape (POST /api/v1/auth/email/request, no email)", r.status_code == 422
        and r.headers["content-type"] == "application/json" and r.json()["detail"][0]["loc"] == ["body", "email"],
        status=r.status_code, detail_loc=r.json()["detail"][0]["loc"])

print(json.dumps({"passed": sum(x["pass"] for x in rows), "total": len(rows), "rows": rows}, indent=1))
