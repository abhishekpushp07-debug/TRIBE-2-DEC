"""Mixed-version proof (Tribe 10, JRN-3 / Q-4): the T9-C1 binary and the current binary serve the same database at once.

Run with the backend's environment (same peppers as the served app):
  /etc/supervisor/emergent-env-exec /root/.venv/bin/python docs/evidence/tribe/phase-010/tools/mixed.py \
      --old-port 8002 --new-port 8001 --old-tree /tmp/t10_old --accounts 6 --out FILE

Each account runs the Tribe 8 and 9 flows across both binaries, crossing between them at every step:
- sign in by ticket (code checked on one binary, session started on the other);
- /me on both, then list devices on one and rename on the other;
- add a backup email on one, then list the methods on the other;
- lock with one version's operator command line, check both refuse, then unlock with the other version's.
After every step, the account document's field names are compared with the previous step: a field written by one
binary must never disappear after the other writes the same document. Codes and tokens stay in memory; nothing
secret is printed. Hosts are built at run time.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import subprocess
import sys
import time
import uuid
from urllib.parse import urlunsplit

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv  # noqa: E402

load_dotenv("/app/backend/.env")
import httpx  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

from modules.identity import email_otp, security  # noqa: E402
from modules.identity.accounts import db_name  # noqa: E402

H = {"x-tribe-app-version": "1.0.0"}
ALLOWED_GONE = {"lock_reason"}  # unlock removes it by design (T9-P2)
CODES: list[str] = []


async def _capture(to, subject, html):
    CODES.append(re.search(r"<strong>(\d{6})</strong>", html).group(1))
email_otp.SENDER["send"] = _capture


LOCK = asyncio.Lock()


async def code_for(d, email: str, scope: str | None = None) -> str:
    async with LOCK:  # one at a time: the provider bulkhead sheds bursts, and each code must pair with its request
        await email_otp.request_code(d, email, f"t10-mixed-{uuid.uuid4().hex[:8]}", scope)
        return CODES.pop()


def lock_cli(tree: str, account: str, *args: str) -> dict:
    p = subprocess.run(["/root/.venv/bin/python", "-m", "modules.identity.security", *args, "--account", account,
                        "--operator", "t10-mixed"], cwd=f"{tree}/backend", capture_output=True, text=True, timeout=60)
    return json.loads(p.stdout) if p.stdout.strip() else {"error": p.stderr.strip()[-160:]}


class Flow:
    def __init__(self, d, clients: dict, trees: dict, first: str):
        self.d, self.c, self.trees = d, clients, trees
        self.a, self.b = (first, "new" if first == "old" else "old")  # every step crosses binaries
        self.errors: list[str] = []
        self.lost: list[str] = []
        self.keys: set[str] = set()
        self.steps = 0

    def expect(self, ok: bool, what: str):
        self.steps += 1
        if not ok:
            self.errors.append(what)

    async def snap(self, acc: str, step: str):
        doc = await self.d.identity_accounts.find_one({"_id": acc}) or {}
        now = set(doc)
        gone = self.keys - now - ALLOWED_GONE
        if gone:
            self.lost.append(f"{step}: {sorted(gone)}")
        self.keys = now

    async def sign_in(self, email: str, verify_on: str, session_on: str, device: str):
        code = await code_for(self.d, email)
        r = await self.c[verify_on].post("/api/v1/auth/email/verify", json={"email": email, "code": code})
        self.expect(r.status_code == 200, f"verify on {verify_on}: {r.status_code}")
        r = await self.c[session_on].post("/api/v1/auth/session", json={"ticket": r.json().get("ticket", "x" * 20),
                                                                       "age_confirmed": True, "device": device})
        self.expect(r.status_code == 200, f"session on {session_on}: {r.status_code}")
        return r.json() if r.status_code == 200 else {}

    async def run(self, i: int):
        a, b = self.a, self.b
        email = f"delivered+t10mix-{i}-{uuid.uuid4().hex[:6]}@resend.dev"
        s = await self.sign_in(email, a, b, "ios")
        acc, sid = s.get("account", {}).get("id"), s.get("session_id")
        if not acc:
            return
        auth = {"Authorization": f"Bearer {s['access_token']}"}
        await self.snap(acc, "sign-in")
        for side in (a, b):
            r = await self.c[side].get("/api/v1/auth/me", headers=auth)
            self.expect(r.status_code == 200 and r.json()["account"]["id"] == acc, f"/me on {side}: {r.status_code}")
        r = await self.c[a].get("/api/v1/auth/devices", headers=auth)
        self.expect(r.status_code == 200 and len(r.json().get("devices", [])) == 1, f"devices on {a}: {r.status_code}")
        r = await self.c[b].patch(f"/api/v1/auth/devices/{sid}", json={"label": f"Phone {i}"}, headers=auth)
        self.expect(r.status_code == 200 and r.json().get("label") == f"Phone {i}", f"rename on {b}: {r.status_code}")
        r = await self.c[a].get("/api/v1/auth/devices", headers=auth)
        self.expect(r.status_code == 200 and r.json()["devices"][0].get("label") == f"Phone {i}", f"label seen on {a}")
        backup = f"delivered+t10mixb-{i}-{uuid.uuid4().hex[:6]}@resend.dev"
        code = await code_for(self.d, backup, "add:" + sid)
        r = await self.c[a].post("/api/v1/auth/methods/email/verify", json={"email": backup, "code": code}, headers=auth)
        self.expect(r.status_code == 200 and len(r.json().get("methods", [])) == 2, f"add backup on {a}: {r.status_code}")
        await self.snap(acc, "add backup")
        r = await self.c[b].get("/api/v1/auth/methods", headers=auth)
        self.expect(r.status_code == 200 and len(r.json().get("methods", [])) == 2, f"methods on {b}: {r.status_code}")
        locked = await asyncio.to_thread(lock_cli, self.trees[a], acc, "lock", "--reason", "compromised")
        self.expect(locked.get("state") == "LOCKED", f"lock by {a} cli: {locked}")
        await self.snap(acc, f"lock by {a}")
        for side in (a, b):
            r = await self.c[side].get("/api/v1/auth/me", headers=auth)
            self.expect(r.status_code == 401, f"/me while locked on {side}: {r.status_code}")
        code = await code_for(self.d, backup)  # the backup email signs in to the same account: refused while locked
        r = await self.c[b].post("/api/v1/auth/email/verify", json={"email": backup, "code": code})
        r = await self.c[a].post("/api/v1/auth/session", json={"ticket": r.json().get("ticket", "x" * 20),
                                                               "age_confirmed": True, "device": "web"})
        self.expect(r.status_code == 403 and r.json().get("locked") is True, f"locked sign-in on {a}: {r.status_code}")
        unlocked = await asyncio.to_thread(lock_cli, self.trees[b], acc, "unlock", "--expected-version",
                                           str(locked.get("security_version", -1)))
        self.expect(unlocked.get("refused") is False, f"unlock by {b} cli: {unlocked}")
        await self.snap(acc, f"unlock by {b}")
        s2 = await self.sign_in(backup, b, a, "android")
        self.expect(s2.get("account", {}).get("id") == acc, "backup email signs in to the same account")
        await self.snap(acc, "sign-in after unlock")


async def main(args) -> dict:
    d = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=8)[db_name()]
    base = {k: urlunsplit(("http", f"localhost:{p}", "", "", "")) for k, p in (("old", args.old_port), ("new", args.new_port))}
    trees = {"old": args.old_tree, "new": "/app"}
    clients = {k: httpx.AsyncClient(base_url=v, headers=H, timeout=30) for k, v in base.items()}
    try:
        flows = [Flow(d, clients, trees, "old" if i % 2 else "new") for i in range(args.accounts)]
        t0 = time.monotonic()
        await asyncio.gather(*(f.run(i) for i, f in enumerate(flows)))
        took = time.monotonic() - t0
    finally:
        for c in clients.values():
            await c.aclose()
    return {"accounts": args.accounts, "steps": sum(f.steps for f in flows), "seconds": round(took, 2),
            "errors": [e for f in flows for e in f.errors], "lost_fields": [x for f in flows for x in f.lost],
            "old_commit": subprocess.run(["git", "-C", args.old_tree, "rev-parse", "--short", "HEAD"],
                                         capture_output=True, text=True).stdout.strip()}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--old-port", type=int, required=True)
    ap.add_argument("--new-port", type=int, required=True)
    ap.add_argument("--old-tree", required=True)
    ap.add_argument("--accounts", type=int, default=6)
    ap.add_argument("--out")
    a = ap.parse_args()
    if security.LOCKED != "LOCKED":
        sys.exit(2)
    res = asyncio.run(main(a))
    text = json.dumps(res, indent=1)
    if a.out:
        open(a.out, "w").write(text)
    print(text)
    sys.exit(0 if not res["errors"] and not res["lost_fields"] else 1)
