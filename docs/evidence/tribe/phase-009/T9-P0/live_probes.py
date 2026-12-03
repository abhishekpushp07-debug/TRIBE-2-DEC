"""T9-P0 live probe (JRN-1 API lines) on preview: 1 sink code. Run: cd backend && python ../docs/evidence/tribe/phase-009/T9-P0/live_probes.py"""
import asyncio
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from live import FOREIGN, WEB, client, cookie_jar, fresh_email, identity_db, masked, sign_in  # noqa: E402


async def main():
    rows, email = [], fresh_email("p0")
    async with client() as c:
        (s,) = await sign_in(c, email, web=True, device="web")
        sid = s.json()["session_id"]
        identity_db().identity_tokens.update_many({"session_id": sid, "kind": "access"},
                                                  {"$set": {"expires_at": datetime.now(timezone.utc) - timedelta(seconds=1)}})
        me0 = await c.get("/api/v1/auth/me", headers={**WEB, **cookie_jar(s)})
        rows.append({"line": "access cookie expired -> /me 401 (the reloaded page)", "pass": me0.status_code == 401})
        r = await c.post("/api/v1/auth/refresh", headers={**WEB, **cookie_jar(s)})
        b = r.json()
        rows.append({"line": "cookie refresh from allowlisted Origin, no CSRF -> 200, fresh csrf, no tokens in body",
                     "pass": r.status_code == 200 and bool(b.get("csrf_token")) and "access_token" not in b
                     and "refresh_token" not in b and all("HttpOnly" in h for h in r.headers.get_list("set-cookie"))})
        me = await c.get("/api/v1/auth/me", headers={**WEB, **cookie_jar(r)})
        rows.append({"line": "/me after refresh -> 200, same session, masked email, csrf matches",
                     "pass": me.status_code == 200 and me.json()["session_id"] == sid
                     and me.json()["account"]["email_masked"] == masked(email) and me.json()["csrf_token"] == b["csrf_token"]})
        evil = await c.post("/api/v1/auth/refresh", headers={**WEB, **cookie_jar(r), "origin": FOREIGN})
        rows.append({"line": "cookie refresh from a foreign Origin -> 403", "pass": evil.status_code == 403})
        no_csrf = await c.post("/api/v1/auth/signout", headers={**WEB, **cookie_jar(r)})
        rows.append({"line": "signout without CSRF -> 403", "pass": no_csrf.status_code == 403})
        out = await c.post("/api/v1/auth/signout", headers={**WEB, **cookie_jar(r), "x-csrf-token": b["csrf_token"]})
        rows.append({"line": "signout with CSRF -> 200", "pass": out.status_code == 200})
    print(json.dumps({"passed": sum(x["pass"] for x in rows), "total": len(rows), "sink_codes": 1, "rows": rows}, indent=1))


asyncio.run(main())
