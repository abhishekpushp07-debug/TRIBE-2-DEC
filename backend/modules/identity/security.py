"""Security lock with fencing (Tribe 9 P2, CS-006, REQ-13..REQ-18; D-36 §2, §5). Operator command line only.

    cd /app/backend && python -m modules.identity.security lock   --account acc_... --reason compromised --operator NAME
    cd /app/backend && python -m modules.identity.security unlock --account acc_... --expected-version N --operator NAME
    cd /app/backend && python -m modules.identity.security show   --account acc_...

- **Lock (REQ-13), in this order:** (1) set `security_state = LOCKED` and the reason, raising `security_version` by 1;
  (2) write the audit record; (3) revoke every session: the tokens are deleted, the sessions are marked revoked, and
  `policy_epoch` moves on, so open sockets close within 1 s.
- **While locked (REQ-14, REQ-17):** `sessions.authenticate` (every authenticated request, and the socket),
  `sessions.refresh` and `sessions.start_session` refuse the account. There's no flag. The locked message is shown
  only at session start, after the code or Google proof.
- **Unlock (REQ-15/16):** a compare-and-set on the expected `security_version`. A stale or replayed unlock is
  refused, audited, and changes nothing.
- **Versions (REQ-18):** only `security_version` moves here. A missing version or state reads as 0 / ACTIVE.
- **Audit:** `identity_audit` holds the action, account ID, reason code, versions, operator name and time. It never
  holds tokens, codes, emails or IPs.
"""
from __future__ import annotations

import argparse
import asyncio
import re
import sys
from datetime import datetime, timezone

from pymongo import ReturnDocument

from .accounts import ulid
from modules.platform_events.producer import with_event
from modules.platform_schema import enums

from .migrations import read as read_doc

LOCKED, ACTIVE = "LOCKED", "ACTIVE"
LOCKED_MESSAGE = "This account is locked for safety. Try again later."
REASON = re.compile(r"^[a-z][a-z_]{2,31}$")


class UnknownAccount(LookupError):
    pass


def is_locked(acc: dict | None) -> bool:
    acc = read_doc("identity_accounts", acc)  # T10 REQ-3: v0 reads as ACTIVE, as before
    return bool(acc) and enums.read("security_state", acc["security_state"]) == LOCKED  # T10 REQ-18: unknown = locked


async def audit(d, action: str, account_id: str, **facts) -> None:
    await d.identity_audit.insert_one({"_id": "aud_" + ulid(), "action": action, "account_id": account_id,
                                       "at": datetime.now(timezone.utc), **facts})


async def revoke_all(d, account_id: str, reason: str) -> int:
    now = datetime.now(timezone.utc)
    r = await d.identity_sessions.update_many({"account_id": account_id, "revoked_at": None},
                                              {"$set": {"revoked_at": now, "revoke_reason": reason}})
    await d.identity_tokens.delete_many({"account_id": account_id})
    await d.identity_accounts.update_one({"_id": account_id}, {"$inc": {"policy_epoch": 1}})
    return r.modified_count


async def lock(d, account_id: str, reason: str, operator: str) -> dict:
    if not REASON.match(reason or ""):
        raise ValueError("reason must be a short code like compromised or owner_request")
    acc = await d.identity_accounts.find_one_and_update(
        {"_id": account_id},
        await with_event(d, {"$set": {"security_state": enums.check("security_state", LOCKED), "lock_reason": reason},
                             "$inc": {"security_version": 1}}, "identity.account_locked", account_id, "security_version"),
        return_document=ReturnDocument.AFTER)
    if acc is None:
        raise UnknownAccount(account_id)
    await audit(d, "lock", account_id, reason=reason, security_version=acc["security_version"], operator=operator)
    ended = await revoke_all(d, account_id, "security_lock")
    return {"state": LOCKED, "security_version": acc["security_version"], "sessions_ended": ended}


async def unlock(d, account_id: str, expected_version: int, operator: str) -> dict:
    acc = await d.identity_accounts.find_one_and_update(
        {"_id": account_id, "security_state": LOCKED, "security_version": expected_version},
        await with_event(d, {"$set": {"security_state": enums.check("security_state", ACTIVE)}, "$unset": {"lock_reason": ""},
                             "$inc": {"security_version": 1}}, "identity.account_unlocked", account_id, "security_version"),
        return_document=ReturnDocument.AFTER)
    if acc is None:
        now = await d.identity_accounts.find_one({"_id": account_id}, {"security_state": 1, "security_version": 1})
        if now is None:
            raise UnknownAccount(account_id)
        await audit(d, "unlock_refused", account_id, expected_version=expected_version,
                    security_version=now.get("security_version", 0), state=now.get("security_state", ACTIVE), operator=operator)
        return {"refused": True, "state": now.get("security_state", ACTIVE), "security_version": now.get("security_version", 0)}
    await audit(d, "unlock", account_id, security_version=acc["security_version"], operator=operator)
    return {"refused": False, "state": ACTIVE, "security_version": acc["security_version"]}


async def show(d, account_id: str) -> dict:
    acc = read_doc("identity_accounts", await d.identity_accounts.find_one({"_id": account_id}))
    if acc is None:
        raise UnknownAccount(account_id)
    return {"state": enums.read("security_state", acc.get("security_state", ACTIVE)), "security_version": acc.get("security_version", 0),
            "identities_version": acc.get("identities_version", 0), "age_state": acc.get("age_state"),
            "live_sessions": await d.identity_sessions.count_documents({"account_id": account_id, "revoked_at": None})}


def main(argv=None) -> int:
    import json
    import os
    from pathlib import Path

    from dotenv import load_dotenv
    from motor.motor_asyncio import AsyncIOMotorClient

    from .accounts import db_name
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    ap = argparse.ArgumentParser(prog="security")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("lock", "unlock", "show"):
        p = sub.add_parser(name)
        p.add_argument("--account", required=True)
        if name != "show":
            p.add_argument("--operator", required=True)
        if name == "lock":
            p.add_argument("--reason", required=True)
        if name == "unlock":
            p.add_argument("--expected-version", type=int, required=True)
    a = ap.parse_args(argv)

    async def go():
        d = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)[db_name()]
        if a.cmd == "lock":
            return await lock(d, a.account, a.reason, a.operator)
        if a.cmd == "unlock":
            return await unlock(d, a.account, a.expected_version, a.operator)
        return await show(d, a.account)
    try:
        out = asyncio.run(go())
    except (UnknownAccount, ValueError) as e:
        print(f"refused: {type(e).__name__}: {e}", file=sys.stderr)
        return 2
    print(json.dumps(out))
    return 2 if out.get("refused") else 0


if __name__ == "__main__":
    sys.exit(main())
