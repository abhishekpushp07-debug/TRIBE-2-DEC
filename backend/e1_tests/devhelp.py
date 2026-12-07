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
    r = run(f)
    _record([r[0]])
    return r


def _record(ids):
    """T21 P0 (D-99): every account a shared helper creates goes on the session ledger (swept at session end)."""
    from tests.harness import account_guard  # noqa: PLC0415
    account_guard.record(ids)


def purge_test_accounts(ids, *, operator, reason, action="test_hygiene:purge", dry_run=False):
    """T21 P0 (D-99): the audited purge. Only accounts whose address matches `account_guard.TEST_ADDRESS` (the known
    test sinks) are disposed, by their own IDs: T16 disposition of their assets and the profile record (as
    `_dispose_synthetic`), then sessions, identities and the account. One `identity_audit` row with the counts."""
    from datetime import UTC, datetime  # noqa: PLC0415

    from modules.identity.accounts import ulid  # noqa: PLC0415
    from tests.harness.account_guard import TEST_ADDRESS, is_test_address  # noqa: PLC0415

    async def f(d):
        ids_ = list(dict.fromkeys(ids))
        accs = {a["_id"]: a async for a in d.identity_accounts.find({"_id": {"$in": ids_}}, {"email": 1})}
        match = [i for i in ids_ if i in accs and is_test_address(accs[i].get("email"))]
        out = {"candidates": len(ids_), "present": len(accs), "matched": len(match),
               "kept_not_test": len(accs) - len(match), "deleted": 0, "dry_run": dry_run}
        if not dry_run:
            await _settled(d, match)
            for account_id in match:
                await _dispose_synthetic(d, account_id)
                await d.identity_sessions.delete_many({"account_id": account_id})
                await d.identity_identities.delete_many({"account_id": account_id})
                for coll in ("trust_abuse_signals", "trust_restrictions"):  # T21 P1: the account's own trust rows
                    await d[coll].delete_many({"account": account_id})
                await d.trust_restriction_heads.delete_one({"_id": account_id})
                out["deleted"] += (await d.identity_accounts.delete_one({"_id": account_id})).deleted_count
            await _drain_revocations(d, match)  # T21 P3: their revocation entries, after the workers are done
        await d.identity_audit.insert_one({"_id": f"aud_{ulid()}", "account_id": None, "action": action,
                                           "operator": operator, "reason": reason, "dry_run": dry_run,
                                           "rule": TEST_ADDRESS.pattern, "counts": out, "at": datetime.now(UTC)})
        return out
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



async def _drain_revocations(d, ids, timeout=15.0):
    """T21 P3 (CS-141): the synthetic accounts' revocation entries end with them. Wait (bounded) until the preview
    workers have fanned them out (no `trust.revoked` row still owed), then remove the entries, their events and
    receipts: purging an entry a consumer still owes sends it to the DLQ as `missing_entity`."""
    loop = asyncio.get_running_loop()
    end, rids = loop.time() + timeout, []
    while True:
        rows = [r async for r in d.trust_revocations.find({"subjects": {"$in": list(ids)}}, {"pending_events": 1})]
        rids = [r["_id"] for r in rows]
        unpublished = sum(bool(r.get("pending_events")) for r in rows)  # D-105: the relay may hold it right now
        owed = await d.events_outbox.count_documents({"type": "trust.revoked", "entity_id": {"$in": rids},
                                                     "todo": {"$exists": True}}) if rids else 0
        if (owed == 0 and unpublished == 0) or loop.time() > end:
            break
        await asyncio.sleep(0.25)
    if not rids:
        return 0
    evs = [e["_id"] async for e in d.events_outbox.find({"type": "trust.revoked", "entity_id": {"$in": rids}},
                                                        {"_id": 1})]
    await d.events_receipts.delete_many({"_id": {"$in": [f"revocation_fanout:{e}" for e in evs]}})
    await d.events_outbox.delete_many({"_id": {"$in": evs}})
    return (await d.trust_revocations.delete_many({"_id": {"$in": rids}})).deleted_count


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
    good, every field value gone, one IDs-only `profile.changed`), then the tombstone itself is removed. T21 P3: once
    the relay has taken the tombstone's events (bounded), so its revocation entry is never written after the purge."""
    from modules.profile import store as profiles  # noqa: PLC0415
    await profiles.erase(d, account_id)
    for _ in range(40):
        if not await d[profiles.PROFILES].find_one({"_id": account_id, "pending_events.0": {"$exists": True}}, {"_id": 1}):
            break
        await asyncio.sleep(0.25)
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
        await _drain_revocations(d, [account_id])  # T21 P3
        return 1
    return run(f)


def delete_accounts(ids):
    """Batch version of delete_account (one client): only tscheck accounts, by their own ids."""
    async def f(d):
        n, done = 0, []
        await _settled(d, list(ids))
        for account_id in ids:
            acc = await d.identity_accounts.find_one({"_id": account_id})
            if not acc or "tscheck" not in str(acc.get("email", "")):
                continue
            await _dispose_synthetic(d, account_id)
            await d.identity_sessions.delete_many({"account_id": account_id})
            await d.identity_identities.delete_many({"account_id": account_id})
            for coll in ("trust_abuse_signals", "trust_restrictions"):  # T21 P2: the account's own trust rows
                await d[coll].delete_many({"account": account_id})
            await d.trust_restriction_heads.delete_one({"_id": account_id})
            await d.identity_accounts.delete_one({"_id": account_id})
            n += 1
            done.append(account_id)
        await _drain_revocations(d, done)  # T21 P3: their revocation entries, after the workers are done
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
    r = run(f)
    _record([a for a, _ in r])
    return r
