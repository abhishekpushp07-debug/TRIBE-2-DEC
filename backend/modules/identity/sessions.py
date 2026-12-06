"""Opaque sessions and refresh rotation (Tribe 8 P4, CS-002, REQ-13..REQ-16; D-02 refinement: not JWT).

- **Tokens:** an access token (15 minutes) and a refresh token (30 days idle). Both are 256-bit values, sent as
  base64url. Only HMAC digests (`IDENTITY_TOKEN_PEPPER`) are stored, in `identity_tokens`, tied to a session
  family in `identity_sessions` (one per device sign-in).
- **First pair:** drawn from `secrets`.
- **Replacement pair:** derived as HMAC(pepper, "next-access" | "next-refresh", old refresh token).
  - It is just as unpredictable: it needs both the server pepper and the old 256-bit token.
  - The server can re-derive the same replacement on a lost-response retry without ever storing a plaintext
    token (REQ-15).
- **Rotation (compare-and-set):** the refresh row moves from `used_at = null` to `used_at = now` exactly once. The
  winner writes 2 durable rows (new access and new refresh).
  - **A used token presented within 10 s** gets the same replacement pair again (REQ-15).
  - **A used token presented later** revokes the whole family (REQ-16).
- **Ticket redemption (CS-001):** a sign-in ticket can be redeemed again only within 10 s of its first redemption,
  so two devices sending the same completion both get a session, each in its own family, for the one account
  (REQ-4). After that the ticket is dead.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
import logging
from dataclasses import dataclass, replace
from datetime import datetime, timedelta, timezone

from pymongo.errors import DuplicateKeyError

from modules.platform_schema import enums

from .accounts import AGE_DECLARED, Account, AgeRequired, resolve_or_create, ulid
from .email_otp import digest as ticket_digest
from . import public
from .security import LOCKED_MESSAGE, audit, is_locked

ACCESS_TTL, REFRESH_IDLE, GRACE = timedelta(minutes=15), timedelta(days=30), timedelta(seconds=10)
assert ACCESS_TTL > timedelta(0) and REFRESH_IDLE > timedelta(0) and GRACE > timedelta(0)  # app-security: no <= 0 lifetimes
DEVICES = ("ios", "android", "web")
UNDER_18 = "Tribe is for students aged 18 and over"
CONFIRM_18 = "Confirm you are 18 or older to continue"
log = logging.getLogger("identity.sessions")
TICKET_DEAD = "That sign-in has expired. Start again."
SIGN_IN_AGAIN = "Your session has ended. Sign in again."


class Refused(Exception):
    def __init__(self, status: int, message: str, **extra):
        super().__init__(message)
        self.status, self.message, self.extra = status, message, extra


def _mac(*parts: str) -> bytes:
    return hmac.new(os.environ["IDENTITY_TOKEN_PEPPER"].encode(), "\x1f".join(parts).encode(), hashlib.sha256).digest()


def tdigest(token: str) -> str:
    return _mac("tok", token).hex()


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def next_pair(refresh_token: str) -> tuple[str, str]:
    return _b64(_mac("next-access", refresh_token)), _b64(_mac("next-refresh", refresh_token))


def csrf_for(session_id: str) -> str:
    """The web CSRF token: bound to the session, so it can be re-derived and checked without storing it."""
    return _b64(_mac("csrf", session_id))


@dataclass(frozen=True)
class Issued:
    access_token: str
    refresh_token: str
    session_id: str
    account: Account
    created: bool = False


async def ensure_indexes(d) -> None:
    await d.identity_tokens.create_index("expires_at", expireAfterSeconds=0)
    await d.identity_tokens.create_index("session_id")
    await d.identity_sessions.create_index("account_id")
    await d.identity_tickets.create_index("expires_at", expireAfterSeconds=0)
    await d.identity_otp.create_index("expires_at", expireAfterSeconds=0)
    await d.identity_otp_requests.create_index("at", expireAfterSeconds=3600)


async def _put_pair(d, session_id: str, account_id: str, access: str, refresh: str, now: datetime) -> None:
    for token, kind, ttl in ((access, "access", ACCESS_TTL), (refresh, "refresh", REFRESH_IDLE)):
        doc = {"kind": enums.check("token_kind", kind), "session_id": session_id, "account_id": account_id, "issued_at": now,
               "expires_at": now + ttl, **({"used_at": None} if kind == "refresh" else {})}
        try:
            await d.identity_tokens.insert_one({"_id": tdigest(token), **doc})
        except DuplicateKeyError:  # a grace-window retry re-derived the same pair: the first write stands
            pass


async def issue(d, account: Account, device: str, created: bool = False) -> Issued:
    now = datetime.now(timezone.utc)
    sid = "ses_" + ulid()
    await d.identity_sessions.insert_one({"_id": sid, "account_id": account.id, "device": enums.check("device", device if device in DEVICES else "unknown"),
                                          "created_at": now, "last_used_at": now, "revoked_at": None})
    access, refresh = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    await _put_pair(d, sid, account.id, access, refresh, now)
    return Issued(access, refresh, sid, account, created)


async def start_session(d, ticket: str, age_confirmed: bool | None, device: str) -> Issued:
    """Exchange a sign-in ticket (from the email code or Google) for a session (REQ-4..REQ-6, REQ-13)."""
    now = datetime.now(timezone.utc)
    tid = ticket_digest("ticket", ticket or "")
    t = await d.identity_tickets.find_one({"_id": tid})
    if not t or t["expires_at"] < now or (t.get("redeemed_at") and now - t["redeemed_at"] > GRACE):
        raise Refused(400, TICKET_DEAD)
    if enums.read("provider", t.get("provider")) == enums.UNUSABLE_PROVIDER:  # T10 REQ-18: can't sign in
        raise Refused(400, TICKET_DEAD)
    try:
        account, created = await resolve_or_create(d, t["provider"], t["subject"], t["email"], age_confirmed is True)
    except ValueError:  # T10 REQ-18: an identity whose provider this binary doesn't know can't sign in
        raise Refused(400, TICKET_DEAD) from None
    except AgeRequired:
        if age_confirmed is False:  # REQ-6: declined; nothing is created and the ticket is spent
            await d.identity_tickets.delete_one({"_id": tid})
            raise Refused(403, UNDER_18, under_18=True) from None
        raise Refused(409, CONFIRM_18, needs_age_confirmation=True) from None
    await _refuse_if_locked(d, account.id, t["provider"])  # T9-P2 (REQ-14): shown only now, after the proof
    if account.age_state != AGE_DECLARED:  # T10-R2 (D-39 item 7): confirm 18+ again, as a new account would
        log.info("age reconfirmation: field=age_state value=%s confirmed=%s", account.age_state, age_confirmed)
        if age_confirmed is not True:
            if age_confirmed is False:  # declined: no session, the ticket is spent, the account is kept
                await d.identity_tickets.delete_one({"_id": tid})
                raise Refused(403, UNDER_18, under_18=True)
            raise Refused(409, CONFIRM_18, needs_age_confirmation=True)
        await d.identity_accounts.update_one(  # only age_state moves (REQ-18): no version changes
            {"_id": account.id}, {"$set": {"age_state": enums.check("age_state", AGE_DECLARED)}})
        account = replace(account, age_state=AGE_DECLARED)
    # first redemption starts the 10 s window (null also matches a missing field)
    await d.identity_tickets.update_one({"_id": tid, "redeemed_at": None}, {"$set": {"redeemed_at": now}})
    issued = await issue(d, account, device, created)
    # Fence (REQ-25): a lock writes its state before it revokes. If it revoked before our insert, this re-read sees
    # the state, so the lock always wins and no session stays alive.
    try:
        await _refuse_if_locked(d, account.id, t["provider"])
    except Refused:
        await revoke_family(d, issued.session_id, "security_lock")
        raise
    return issued


async def _refuse_if_locked(d, account_id: str, provider: str) -> None:
    if is_locked(await d.identity_accounts.find_one({"_id": account_id}, {"security_state": 1})):
        await audit(d, "sign_in_refused_locked", account_id, provider=provider)
        raise Refused(403, LOCKED_MESSAGE, locked=True)


async def revoke_family(d, session_id: str, reason: str) -> bool:
    """End one session family: its tokens stop working at once and the account's policy epoch moves on."""
    now = datetime.now(timezone.utc)
    s = await d.identity_sessions.find_one_and_update({"_id": session_id, "revoked_at": None},
                                                      {"$set": {"revoked_at": now, "revoke_reason": reason}})
    await d.identity_tokens.delete_many({"session_id": session_id})
    if s is None:
        return False
    await d.identity_accounts.update_one({"_id": s["account_id"]}, {"$inc": {"policy_epoch": 1}})
    return True


async def refresh(d, refresh_token: str) -> Issued:
    now = datetime.now(timezone.utc)
    rid = tdigest(refresh_token or "")
    doc = await d.identity_tokens.find_one({"_id": rid, "kind": "refresh"})
    if not doc or doc["expires_at"] < now:
        raise Refused(401, SIGN_IN_AGAIN)
    sess = await d.identity_sessions.find_one({"_id": doc["session_id"]})
    if not sess or sess.get("revoked_at"):
        raise Refused(401, SIGN_IN_AGAIN)
    if is_locked(await d.identity_accounts.find_one({"_id": sess["account_id"]}, {"security_state": 1})):
        raise Refused(401, SIGN_IN_AGAIN)  # T9-P2 (REQ-14): no refresh while locked
    if await public.erased(d, [sess["account_id"]]):
        raise Refused(401, SIGN_IN_AGAIN)  # T18 P3b-3: a restored session of an erased account is refused
    won = await d.identity_tokens.update_one({"_id": rid, "used_at": None}, {"$set": {"used_at": now}})
    if won.modified_count != 1:
        used = (await d.identity_tokens.find_one({"_id": rid}) or {}).get("used_at")
        if not used or now - used > GRACE:  # REQ-16: replay after the grace window ends the whole family
            await revoke_family(d, sess["_id"], "refresh_reuse")
            raise Refused(401, SIGN_IN_AGAIN)
    access, new_refresh = next_pair(refresh_token)  # REQ-14 (winner) and REQ-15 (lost-response retry): same pair
    await _put_pair(d, sess["_id"], sess["account_id"], access, new_refresh, now)
    if won.modified_count == 1:
        await d.identity_sessions.update_one({"_id": sess["_id"]}, {"$set": {"last_used_at": now}})
    acc = Account.from_mongo(await d.identity_accounts.find_one({"_id": sess["account_id"]}))
    return Issued(access, new_refresh, sess["_id"], acc)


async def authenticate(d, access_token: str) -> tuple[dict, dict] | None:
    """(session, account) for a live access token, else None. Always read from the database: no cached decision."""
    doc = await d.identity_tokens.find_one({"_id": tdigest(access_token or ""), "kind": "access"})
    if not doc or doc["expires_at"] < datetime.now(timezone.utc):
        return None
    sess = await d.identity_sessions.find_one({"_id": doc["session_id"]})
    if not sess or sess.get("revoked_at"):
        return None
    acc = await d.identity_accounts.find_one({"_id": sess["account_id"]})
    if not acc or is_locked(acc) or await public.erased(d, [acc["_id"]]):  # T18 P3b-3: erased dominates a restore
        return None
    return sess, acc  # T9-P2 (REQ-17): every authenticated path, no flag


async def session_of_refresh(d, refresh_token: str) -> str | None:
    doc = await d.identity_tokens.find_one({"_id": tdigest(refresh_token or ""), "kind": "refresh"}, {"session_id": 1})
    return doc["session_id"] if doc else None
