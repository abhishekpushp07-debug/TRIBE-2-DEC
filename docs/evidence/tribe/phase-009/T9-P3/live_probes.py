"""T9-P3 live probes (JRN-10, JRN-11) on preview: 5 sink codes. Run: cd backend && python ../docs/evidence/tribe/phase-009/T9-P3/live_probes.py"""
import asyncio
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from live import BACKEND, bearer, client, fresh_email, masked, sign_in  # noqa: E402

M = "/api/v1/auth/methods"


def add_code(email, session_id):
    p = subprocess.run([sys.executable, "tests/identity_sink.py", "add-code", email, session_id], cwd=BACKEND,
                       capture_output=True, text=True, timeout=60)
    assert p.returncode == 0 and "code: " in p.stdout, p.returncode
    return p.stdout.split("code: ", 1)[1][:6]


def shape(r):
    b = r.json() if r.content else None
    if isinstance(b, dict) and "instance" in b:
        b = {**b, "instance": "<path>"}
    return r.status_code, r.headers.get("content-type"), b


async def main():
    rows = []
    add = lambda line, ok, **kw: rows.append({"line": line, "pass": bool(ok), **kw})  # noqa: E731
    main_e, backup_e, b_e = fresh_email("p3a"), fresh_email("p3k"), fresh_email("p3b")
    async with client() as c:
        (a,) = await sign_in(c, main_e)
        ha, sa = bearer(a), a.json()["session_id"]
        req = await c.post(f"{M}/email/request", headers=ha, json={"email": backup_e})
        v = await c.post(f"{M}/email/verify", headers=ha, json={"email": backup_e, "code": add_code(backup_e, sa)})
        shown = [m["display"] for m in v.json().get("methods", [])]
        add("JRN-10 add backup email: request 200, code confirms, listed masked",
            req.status_code == 200 and v.status_code == 200 and shown == [masked(main_e), masked(backup_e)]
            and backup_e not in v.text and main_e not in v.text)
        await c.post("/api/v1/auth/signout", headers=ha)
        (again,) = await sign_in(c, backup_e)
        add("JRN-10 sign in with the backup email opens the same acc_ account",
            again.json()["account"]["id"] == a.json()["account"]["id"])
        ha2, sa2 = bearer(again), again.json()["session_id"]
        (bb,) = await sign_in(c, b_e)
        hb = bearer(bb)
        owned = await c.post(f"{M}/email/verify", headers=ha2, json={"email": b_e, "code": add_code(b_e, sa2)})
        add("JRN-11 an email owned by another account: 'This email can't be added.' after the code",
            owned.status_code == 409 and owned.json()["title"] == "This email can't be added.")
        cap = await c.post(f"{M}/email/request", headers=ha2, json={"email": fresh_email("p3x")})
        add("JRN-11 a 4th identity (3rd email) is refused before any code is sent",
            cap.status_code == 409 and cap.json()["title"] == "You can have up to 2 emails and 1 Google sign-in.")
        only = (await c.get(M, headers=hb)).json()["methods"]
        last = await c.delete(f"{M}/{only[0]['id']}", headers=hb)
        after = (await c.get(M, headers=hb)).json()["methods"]
        add("JRN-11 removing the only method is refused; unchanged",
            last.status_code == 409 and last.json()["title"] == "You can't remove your only sign-in method." and after == only)
        foreign = await c.delete(f"{M}/{only[0]['id']}", headers=ha2)
        made = await c.delete(f"{M}/mth_000000000000000000000000", headers=ha2)
        ref = await c.get("/api/v1/__nonexistent__")
        add("Q-6 another account's method == made-up ID == unknown path (canonical 404)",
            shape(foreign) == shape(made) == shape(ref))
        for h in (ha2, hb):
            await c.post("/api/v1/auth/signout", headers=h)
    print(json.dumps({"passed": sum(x["pass"] for x in rows), "total": len(rows), "sink_codes": 5, "rows": rows}, indent=1))


asyncio.run(main())
