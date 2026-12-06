"""T9-B helpers: in-process tickets, lock CLI, account reads. Tokens never printed."""
import json
import secrets
import subprocess
from datetime import datetime, timedelta, timezone

from devhelp import run  # noqa: F401
from modules.identity import email_otp

ORIGIN = "https://tribe-campus-1--8mnnzfpi.preview.emergentagent.com"


def acc_email(account_id):
    return run(lambda d: d.identity_accounts.find_one({"_id": account_id}))["email"]


def make_ticket(email):
    t = secrets.token_urlsafe(32)

    async def f(d):
        await d.identity_tickets.insert_one({"_id": email_otp.digest("ticket", t), "provider": "email_otp",
                                             "subject": email, "email": email,
                                             "expires_at": datetime.now(timezone.utc) + timedelta(minutes=10)})
    run(f)
    return t


def cli(*args):
    p = subprocess.run(["python", "-m", "modules.identity.security", *args], cwd="/app/backend",
                       capture_output=True, text=True, timeout=60)
    out = json.loads(p.stdout) if p.stdout.strip() else None
    return p.returncode, out, p.stderr


def lock(acc, reason="compromised"):
    return cli("lock", "--account", acc, "--reason", reason, "--operator", "tscheck-op")


def unlock(acc, v):
    return cli("unlock", "--account", acc, "--expected-version", str(v), "--operator", "tscheck-op")


def account(acc):
    return run(lambda d: d.identity_accounts.find_one({"_id": acc}))


def audits(acc):
    async def f(d):
        return await d.identity_audit.find({"account_id": acc}).sort("at", 1).to_list(100)
    return run(f)
