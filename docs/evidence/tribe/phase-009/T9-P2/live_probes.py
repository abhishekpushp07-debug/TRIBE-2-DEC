"""T9-P2 live probes (JRN-8, JRN-9) on preview with the real operator command line: 2 sink codes.
Run: cd backend && python ../docs/evidence/tribe/phase-009/T9-P2/live_probes.py"""
import asyncio
import json
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from live import BACKEND, BASE, V, bearer, client, fresh_email, identity_db, sign_in, sink_code  # noqa: E402

LOCKED = "This account is locked for safety. Try again later."


def cli(*a):
    p = subprocess.run([sys.executable, "-m", "modules.identity.security", *a], cwd=BACKEND, capture_output=True,
                       text=True, timeout=60)
    return p.returncode, json.loads(p.stdout) if p.stdout.strip().startswith("{") else None


async def main():
    import websockets
    rows = []
    add = lambda line, ok, **kw: rows.append({"line": line, "pass": bool(ok), **kw})  # noqa: E731
    email = fresh_email("p2")
    async with client() as c:
        s = await sign_in(c, email, n=3)
        acc = s[0].json()["account"]["id"]
        url = BASE.replace("https://", "wss://") + "/api/v1/auth/live"
        async with websockets.connect(url, additional_headers=V) as ws:
            await ws.send(json.dumps({"type": "auth", "access_token": s[0].json()["access_token"]}))
            assert json.loads(await ws.recv())["type"] == "ready"
            t0 = time.perf_counter()
            rc, out = cli("lock", "--account", acc, "--reason", "test_drill", "--operator", "e1-live-probe")
            code = None
            try:
                while True:
                    await asyncio.wait_for(ws.recv(), timeout=6)
            except websockets.ConnectionClosed as e:
                code = e.rcvd.code if e.rcvd else None
            me = [(await c.get("/api/v1/auth/me", headers=bearer(r))).status_code for r in s]
            secs = time.perf_counter() - t0
        add("JRN-8 lock (CLI) -> 3 sessions 401, socket 4401, < 5 s (CLI start included)",
            rc == 0 and out["sessions_ended"] == 3 and me == [401] * 3 and code == 4401 and secs < 5, seconds=round(secs, 2))
        ref = await c.post("/api/v1/auth/refresh", json={"refresh_token": s[1].json()["refresh_token"]}, headers=V)
        add("JRN-8 refresh refused", ref.status_code == 401)
        v = await c.post("/api/v1/auth/email/verify", json={"email": email, "code": sink_code(email)}, headers=V)
        again = await c.post("/api/v1/auth/session", json={"ticket": v.json()["ticket"], "age_confirmed": True}, headers=V)
        add("JRN-8 sign in again: code verifies, then the locked message",
            v.status_code == 200 and again.status_code == 403 and again.json()["title"] == LOCKED)
        audit = list(identity_db().identity_audit.find({"account_id": acc}, {"_id": 0, "at": 0}))
        add("JRN-8 audit: reason code, no credentials",
            [a["action"] for a in audit] == ["lock", "sign_in_refused_locked"] and audit[0]["reason"] == "test_drill"
            and "@" not in json.dumps(audit) and not any(r.json()["access_token"] in json.dumps(audit) for r in s))
        v1 = out["security_version"]
        stale = cli("unlock", "--account", acc, "--expected-version", str(v1 - 1), "--operator", "e1-live-probe")
        right = cli("unlock", "--account", acc, "--expected-version", str(v1), "--operator", "e1-live-probe")
        cli("lock", "--account", acc, "--reason", "test_drill", "--operator", "e1-live-probe")
        replay = cli("unlock", "--account", acc, "--expected-version", str(v1), "--operator", "e1-live-probe")
        add("JRN-9 stale unlock refused; right unlock works; replay after a newer lock refused; stays locked",
            stale[0] == 2 and right[0] == 0 and right[1]["state"] == "ACTIVE" and replay[0] == 2
            and replay[1]["state"] == "LOCKED", versions=[v1, right[1]["security_version"], replay[1]["security_version"]])
    print(json.dumps({"passed": sum(x["pass"] for x in rows), "total": len(rows), "sink_codes": 2, "rows": rows}, indent=1))


asyncio.run(main())
