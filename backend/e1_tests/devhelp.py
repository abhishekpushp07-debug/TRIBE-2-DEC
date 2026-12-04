"""Synthetic accounts/sessions via the product's own functions (sink exhausted; briefing-approved). Tokens never printed."""
import asyncio
import os
import sys
import uuid

from dotenv import load_dotenv

sys.path.insert(0, "/app/backend")
load_dotenv("/app/backend/.env")

from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

from modules.identity import accounts, sessions  # noqa: E402

API = "http://localhost:8001/api/v1"
H = {"x-tribe-app-version": "1.0.0"}


def auth(tok):
    return {**H, "Authorization": f"Bearer {tok}"}


def run(coro_fn):
    async def go():
        c = AsyncIOMotorClient(os.environ["MONGO_URL"], maxPoolSize=2)
        try:
            return await coro_fn(c[accounts.db_name()])
        finally:
            c.close()
    return asyncio.run(go())


def make_account(label, devices):
    """Returns (account_id, [(session_id, access_token), ...])."""
    email = f"delivered+t9a-tscheck-{label}-{uuid.uuid4().hex[:8]}@resend.dev"

    async def f(d):
        acc, _ = await accounts.resolve_or_create(d, "email_otp", email, email, True)
        out = []
        for dev in devices:
            i = await sessions.issue(d, acc, dev)
            out.append((i.session_id, i.access_token))
        return acc.id, out
    return run(f)


def session_doc(sid):
    return run(lambda d: d.identity_sessions.find_one({"_id": sid}))
