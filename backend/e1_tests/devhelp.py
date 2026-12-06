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


def scoped_code(email, session_id):
    """T11-A: plant a backup-email code exactly as request_code stores it (no mail, no sink)."""
    import secrets as _s
    from datetime import datetime, timezone
    from modules.identity import email_otp
    from modules.identity.email_otp import canonical_email, digest
    e, code = canonical_email(email), f"{_s.randbelow(10**6):06d}"
    ids = ("add:" + session_id, e)

    async def f(d):
        await d.identity_otp.replace_one({"_id": digest("otp-id", *ids)}, {"digest": digest("otp", *ids, code),
                                         "expires_at": datetime.now(timezone.utc) + email_otp.CODE_TTL, "wrong": 0}, upsert=True)
        return code
    return run(f)


async def _settled(d, ids, timeout=30.0):
    """T16 P4 triage: wait until the shared preview workers have finished these accounts' events (nothing pending on
    the account, no outbox row still owing a consumer) before the account is deleted. Deleting first sent every
    still-owed event to the DLQ as `missing_entity` (1036 rows of test residue from repeated suite runs). Bounded,
    so a test that deletes while workers are paused does not hang."""
    loop = asyncio.get_running_loop()
    end = loop.time() + timeout
    while loop.time() < end:
        pending = await d.identity_accounts.count_documents({"_id": {"$in": ids}, "pending_events.0": {"$exists": True}})
        owed = await d.events_outbox.count_documents({"entity_id": {"$in": ids}, "todo": {"$exists": True}})
        if pending == 0 and owed == 0:
            return True
        await asyncio.sleep(0.25)
    return False



async def _dispose_synthetic(d, account_id):
    """T20 P1-R1 (D-87): a synthetic account's assets go through T16 disposition (crypto-shred) before the account
    record does, after its safety `case_evidence` retain holds are removed; T20 P2a (D-88): then its profile record.
    Only ever called for tscheck accounts."""
    from modules.platform_storage import disposition  # noqa: PLC0415
    aids = [a["_id"] async for a in d.storage_assets.find({"owner": account_id}, {"_id": 1})]
    await d.storage_holds.delete_many({"target": {"$in": aids}, "kind": "retain", "reason": "case_evidence",
                                       "operator": {"$regex": "^safety:"}})
    out = await disposition.erase_owner(d, account_id)
    await _remove_synthetic_profile(d, account_id)
    return out


async def _remove_synthetic_profile(d, account_id):
    """T20 P2a (D-88): a synthetic owner's profile record goes too. First the public T18 erase (handle retired for
    good, every field value gone, one IDs-only `profile.changed`), then the tombstone itself is removed."""
    from modules.profile import store as profiles  # noqa: PLC0415
    await profiles.erase(d, account_id)
    return (await d[profiles.PROFILES].delete_one({"_id": account_id, "state": "erased"})).deleted_count

def delete_account(account_id):
    """Remove only the synthetic account this suite created (by its own id) and its sessions/identities."""
    async def f(d):
        await _settled(d, [account_id])
        acc = await d.identity_accounts.find_one({"_id": account_id})
        if not acc or "tscheck" not in str(acc.get("email", "")):
            return 0
        await _dispose_synthetic(d, account_id)
        await d.identity_sessions.delete_many({"account_id": account_id})
        await d.identity_identities.delete_many({"account_id": account_id})
        await d.identity_accounts.delete_one({"_id": account_id})
        return 1
    return run(f)


def delete_accounts(ids):
    """Batch version of delete_account (one client): only tscheck accounts, by their own ids."""
    async def f(d):
        n = 0
        await _settled(d, list(ids))
        for account_id in ids:
            acc = await d.identity_accounts.find_one({"_id": account_id})
            if not acc or "tscheck" not in str(acc.get("email", "")):
                continue
            await _dispose_synthetic(d, account_id)
            await d.identity_sessions.delete_many({"account_id": account_id})
            await d.identity_identities.delete_many({"account_id": account_id})
            await d.identity_accounts.delete_one({"_id": account_id})
            n += 1
        return n
    return run(f)


def make_accounts(label, n, device="ios"):
    """Batch make_account (one Mongo client): [(account_id, [(session_id, token)])]."""
    async def f(d):
        out = []
        for i in range(n):
            email = f"delivered+t9a-tscheck-{label}{i}-{uuid.uuid4().hex[:8]}@resend.dev"
            acc, _ = await accounts.resolve_or_create(d, "email_otp", email, email, True)
            s = await sessions.issue(d, acc, device)
            out.append((acc.id, [(s.session_id, s.access_token)]))
        return out
    return run(f)
