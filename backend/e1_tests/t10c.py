"""T10-C helpers: devhelp tickets (no sink codes), old (:8003, T9-C1) vs new (:8001) binaries, current operator CLI."""
import json
import os
import subprocess
import sys
import uuid
from datetime import datetime, timedelta, timezone

import httpx

sys.path.insert(0, "/app/backend")
import devhelp  # noqa: E402,F401  (loads .env)
from modules.identity import email_otp  # noqa: E402

BASE = {"old": "http://localhost:8003/api/v1", "new": "http://localhost:8001/api/v1"}
H = {"x-tribe-app-version": "1.0.0"}


def email(tag):
    return f"delivered+tscheck-t10c-{tag}-{uuid.uuid4().hex[:8]}@resend.dev"


def ticket(addr, provider="email_otp"):
    tk = __import__("secrets").token_urlsafe(32)
    now = datetime.now(timezone.utc)
    devhelp.run(lambda d: d.identity_tickets.insert_one({"_id": email_otp.digest("ticket", tk), "provider": provider,
                                                         "subject": addr, "email": addr,
                                                         "expires_at": now + timedelta(minutes=10)}))
    return tk


def call(side, method, path, tok=None, **kw):
    h = {**H, "X-Forwarded-For": f"10.9.{uuid.uuid4().int % 250}.{uuid.uuid4().int % 250}"}
    if tok:
        h["Authorization"] = f"Bearer {tok}"
    with httpx.Client(timeout=30) as c:
        return c.request(method, BASE[side] + path, headers=h, **kw)


def session(side, tk, age=True, device="ios"):
    body = {"ticket": tk, "device": device}
    if age is not None:
        body["age_confirmed"] = age
    return call(side, "POST", "/auth/session", json=body)


def acc_doc(aid):
    return devhelp.run(lambda d: d.identity_accounts.find_one({"_id": aid}))


def cli(*args):
    p = subprocess.run(["/root/.venv/bin/python", "-m", "modules.identity.security", *args, "--operator", "tscheck-t10c"],
                       cwd="/app/backend", capture_output=True, text=True, timeout=60)
    return json.loads(p.stdout) if p.stdout.strip() else {"error": p.stderr[-200:]}


def old_up():
    try:
        return call("old", "GET", "/auth/me").status_code == 401
    except Exception:
        return False
