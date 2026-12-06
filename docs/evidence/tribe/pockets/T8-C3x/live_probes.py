"""T8-C3x live probes (JRN-14, JRN-15) against the preview backend named in mobile/.env.

Run: cd backend && python ../docs/evidence/tribe/pockets/T8-C3x/live_probes.py
Output (stdout, JSON): paths and labels only; no hosts, tokens or emails. Synthetic requests only: no code is
requested (every email body is malformed or absent), no session is minted.
"""
import json
from pathlib import Path

import httpx
from dotenv import dotenv_values

REPO = Path(__file__).resolve().parents[5]
BASE = dotenv_values(REPO / "mobile" / ".env")["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
V = {"x-tribe-app-version": "1.0.0"}
BAD = {"content": b"{bad", "headers": {"content-type": "application/json"}}
PROBLEM = "application/problem+json"
rows = []


def shape(r):
    body = r.json() if r.content else None
    if isinstance(body, dict) and "instance" in body:
        body = {**body, "instance": "<path>"}
    return r.status_code, r.headers.get("content-type"), body


def canonical(r, path):
    return (r.status_code == 404 and r.headers.get("content-type") == PROBLEM and "location" not in r.headers
            and r.json() == {"type": "about:blank", "title": "Not Found", "status": 404, "instance": path})


with httpx.Client(base_url=BASE, timeout=20, follow_redirects=False) as c:
    ref_slash = c.get("/api/v1/__nonexistent__/")
    rows.append({"line": "JRN-14 GET /api/v1/__nonexistent__/", "pass": canonical(ref_slash, "/api/v1/__nonexistent__/"),
                 "status": ref_slash.status_code})
    for p in ("/api/v1/auth/me/", "/api/v1/release/", "/api/v1/flags/", "/api/v1/integrations/aitools-link/", "/api"):
        r = c.get(p)
        rows.append({"line": f"JRN-14 GET {p}", "pass": canonical(r, p) and shape(r) == shape(ref_slash),
                     "status": r.status_code})
    ref_bad = c.post("/api/v1/__nonexistent__", **BAD)
    rows.append({"line": "JRN-14 POST {bad /api/v1/__nonexistent__", "pass": canonical(ref_bad, "/api/v1/__nonexistent__"),
                 "status": ref_bad.status_code})
    for p in ("/api/v1/auth/email/request", "/api/v1/auth/email/verify", "/api/v1/auth/google/exchange",
              "/api/v1/auth/session", "/api/v1/auth/refresh"):
        r = c.post(p, **BAD)
        rows.append({"line": f"JRN-14 POST {{bad {p} (no app version)", "pass": canonical(r, p) and shape(r) == shape(ref_bad),
                     "status": r.status_code})

    r = c.post("/api/v1/auth/email/request", content=b"{bad", headers={**BAD["headers"], **V})
    rows.append({"line": "JRN-15 POST {bad /api/v1/auth/email/request (flag on) -> 422 as before",
                 "pass": r.status_code == 422 and r.headers["content-type"] == "application/json"
                 and [(e["type"], e["loc"]) for e in r.json()["detail"]] == [("json_invalid", ["body", 1])],
                 "status": r.status_code})
    r = c.post("/api/v1/auth/session", json={"ticket": "x" * 43}, headers=V)
    rows.append({"line": "JRN-15 POST /api/v1/auth/session valid body, unknown ticket (flag on) -> processed: 400 ticket expired",
                 "pass": r.status_code == 400 and r.headers["content-type"] == PROBLEM
                 and r.json()["title"] == "That sign-in has expired. Start again.", "status": r.status_code})
    r = c.get("/api/v1/export")
    page = c.get(r.headers.get("location", "/api/v1/export/"))
    rows.append({"line": "JRN-15 GET /api/v1/export -> 307 /api/v1/export/ -> download page",
                 "pass": r.status_code == 307 and r.headers.get("location") == "/api/v1/export/" and page.status_code == 200
                 and "Tribe: skills &amp; plan bundle" in page.text, "status": [r.status_code, page.status_code]})

print(json.dumps({"passed": sum(x["pass"] for x in rows), "total": len(rows), "rows": rows}, indent=1))
