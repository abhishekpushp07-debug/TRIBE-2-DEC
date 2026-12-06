"""Accounts and identities (Tribe 8 P1, CS-001, REQ-1..REQ-6).

- **Account:** `identity_accounts`, one document per person.
  - `_id = acc_<ULID>`, which never changes (REQ-1).
  - `email`: the canonical verified email, unique when present.
  - `primary_identity`: the identity that created it, unique.
  - `age_state = AGE_DECLARED`; no birthdate is stored (REQ-5).
  - `policy_epoch`.
- **Identity:** `identity_identities`, `_id = "<provider>:<subject>"`, unique (REQ-2). `email_otp` uses the canonical
  email as its subject; `google` uses the Google subject.
- **Linking (REQ-3):** an identity whose verified email matches an account's verified email joins that account.
- **One account under races (REQ-4):** creation relies on the unique `primary_identity` and `email` indexes. The loser
  of a race re-reads the winner's account, so both callers get the same account.
- **No 18+ confirmation (REQ-6):** a new person who has not confirmed gets AgeRequired, and nothing is written.
"""
from __future__ import annotations

import os
import secrets
import time
import unicodedata
from dataclasses import dataclass
from datetime import datetime, timezone

from pymongo.errors import DuplicateKeyError

from modules.platform_events.producer import with_event
from modules.platform_schema import enums

from .migrations import ACCOUNT_V1_DEFAULTS, read as read_doc

PROVIDERS = ("email_otp", "google")
AGE_DECLARED = "AGE_DECLARED"
_CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


class AgeRequired(Exception):
    """A new account needs the 18+ confirmation first (REQ-5/REQ-6). Nothing was written."""


class InvalidEmail(ValueError):
    pass


def ulid(now_ms: int | None = None) -> str:
    """26-character ULID: a 48-bit millisecond timestamp, then 80 random bits, in Crockford base32."""
    n = ((now_ms if now_ms is not None else int(time.time() * 1000)) << 80) | secrets.randbits(80)
    return "".join(_CROCKFORD[(n >> (5 * i)) & 31] for i in range(25, -1, -1))


def new_account_id() -> str:
    return "acc_" + ulid()


def canonical_email(raw: str) -> str:
    """Trimmed, Unicode NFC, lowercase, applied once on write (REQ-2)."""
    e = unicodedata.normalize("NFC", (raw or "").strip()).lower()
    local, _, domain = e.rpartition("@")
    if not local or "." not in domain or any(c.isspace() for c in e) or len(e) > 254:
        raise InvalidEmail("not an email address")
    return e


def mask_email(email: str) -> str:
    """For logs and screens: first letter and domain only (REQ-21)."""
    local, _, domain = (email or "").partition("@")
    return f"{local[:1]}…@{domain}" if domain else "…"


@dataclass(frozen=True)
class Account:
    id: str
    email: str | None
    age_state: str
    policy_epoch: int

    @classmethod
    def from_mongo(cls, d: dict) -> "Account":
        d = read_doc("identity_accounts", d)  # T10 REQ-3: the one read adapter
        return cls(d["_id"], d.get("email"), enums.read("age_state", d.get("age_state")), d.get("policy_epoch", 0))


def db_name() -> str:
    return os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]


_INDEXED: set[str] = set()


async def ensure_indexes(d) -> None:
    """Idempotent. The one-account guarantee (REQ-4) rests on these unique indexes, so writers call it first."""
    if d.name in _INDEXED:
        return
    await d.identity_accounts.create_index("primary_identity", unique=True)
    await d.identity_accounts.create_index("email", unique=True, partialFilterExpression={"email": {"$type": "string"}})
    await d.identity_identities.create_index("account_id")
    _INDEXED.add(d.name)


async def _link(d, ident_id: str, provider: str, subject: str, email: str | None, account_id: str) -> str:
    try:
        await d.identity_identities.insert_one({"_id": ident_id, "provider": provider, "subject": subject, "email": email,
                                                "account_id": account_id, "created_at": datetime.now(timezone.utc)})
        return account_id
    except DuplicateKeyError:  # a concurrent completion linked it first: theirs is the answer
        return (await d.identity_identities.find_one({"_id": ident_id}))["account_id"]


async def resolve_or_create(d, provider: str, subject: str, verified_email: str | None,
                            age_confirmed: bool) -> tuple[Account, bool]:
    """Return (account, created). Idempotent and safe under concurrent identical completions."""
    if provider not in PROVIDERS:
        raise ValueError("unknown identity provider")
    enums.check("provider", provider)  # T10 REQ-19
    await ensure_indexes(d)
    email = canonical_email(verified_email) if verified_email else None
    if provider == "email_otp":
        subject = email or canonical_email(subject)
    ident_id = f"{provider}:{subject}"
    found = await d.identity_identities.find_one({"_id": ident_id})
    if found:
        if enums.read("provider", found.get("provider")) == enums.UNUSABLE_PROVIDER:  # T10 REQ-18
            raise ValueError("this identity can't be used to sign in")
        return Account.from_mongo(await d.identity_accounts.find_one({"_id": found["account_id"]})), False
    if email:
        acc = await d.identity_accounts.find_one({"email": email})
        if acc:  # REQ-3: same verified email -> same account
            acc_id = await _link(d, ident_id, provider, subject, email, acc["_id"])
            return Account.from_mongo(await d.identity_accounts.find_one({"_id": acc_id})), False
        backup = await d.identity_identities.find_one({"provider": "email_otp", "email": email})
        if backup and not await d.identity_identities.find_one({"account_id": backup["account_id"], "provider": provider}):
            # T9 REQ-22: a verified email matching any email identity (a backup email) links to that account, within
            # the cap of one Google identity per account (REQ-23)
            acc_id = await _link(d, ident_id, provider, subject, email, backup["account_id"])
            return Account.from_mongo(await d.identity_accounts.find_one({"_id": acc_id})), False
    if not age_confirmed:
        raise AgeRequired()
    doc = {"_id": new_account_id(), "primary_identity": ident_id, "age_state": enums.check("age_state", AGE_DECLARED), "policy_epoch": 0,
           "created_at": datetime.now(timezone.utc), **ACCOUNT_V1_DEFAULTS, "schema_v": 1}  # T10 REQ-13: the v1 shape
    if email:
        doc["email"] = email
    created = True
    try:
        await d.identity_accounts.insert_one(doc)
        acc_id = doc["_id"]
    except DuplicateKeyError:  # REQ-4: the other device won; use its account
        created = False
        acc = await d.identity_accounts.find_one({"$or": [{"primary_identity": ident_id}] + ([{"email": email}] if email else [])})
        acc_id = acc["_id"]
    acc_id = await _link(d, ident_id, provider, subject, email, acc_id)
    return Account.from_mongo(await d.identity_accounts.find_one({"_id": acc_id})), created


# ---------------------------------------------------------------- Sign-in methods (Tribe 9 P3, CS-005, REQ-19..REQ-24)
MAX_EMAILS, MAX_IDENTITIES = 2, 3
CANT_ADD = "This email can't be added."
CAP = "You can have up to 2 emails and 1 Google sign-in."
LAST = "You can't remove your only sign-in method."
BUSY = "Something changed at the same time. Try again."


class MethodRefused(Exception):
    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


def method_id(ident_id: str) -> str:
    """An opaque, stable handle: the identity key holds the email, so it never leaves the server."""
    from .email_otp import digest
    return "mth_" + digest("method", ident_id)[:24]


async def _identities(d, account_id: str) -> list[dict]:
    return await d.identity_identities.find({"account_id": account_id}).sort("created_at", 1).to_list(MAX_IDENTITIES + 5)


def _room(ids: list[dict]) -> bool:
    return len(ids) < MAX_IDENTITIES and sum(i["provider"] == "email_otp" for i in ids) < MAX_EMAILS


async def _bump(d, account_id: str, seen: int, event: str) -> bool:
    """Compare-and-set on identities_version (missing = 0). Only the identity set moves it (REQ-18).
    Tribe 13 REQ-5: the same update appends the `event` (rev = the new identities_version)."""
    cond = {"$in": [seen]} if seen else {"$in": [0, None]}
    r = await d.identity_accounts.update_one({"_id": account_id, "identities_version": cond},
                                             await with_event(d, {"$inc": {"identities_version": 1}}, event,
                                                              account_id, "identities_version"))
    return r.modified_count == 1


async def list_methods(d, account_id: str) -> dict:
    ids = await _identities(d, account_id)
    return {"methods": [{"id": method_id(i["_id"]), "provider": enums.read("provider", i.get("provider")),
                         "display": "Google" if i["provider"] == "google" else mask_email(i.get("email") or ""),
                         "removable": len(ids) > 1} for i in ids],
            "can_add_email": _room(ids)}


async def check_room(d, account_id: str) -> None:
    if not _room(await _identities(d, account_id)):
        raise MethodRefused(CAP)


async def add_email(d, account_id: str, email: str) -> None:
    """Called only after the scoped code proved control of `email` (REQ-21: the refusal shows only now)."""
    await ensure_indexes(d)
    if await d.identity_identities.find_one({"email": email}) or await d.identity_accounts.find_one({"email": email}):
        raise MethodRefused(CANT_ADD)
    acc = await d.identity_accounts.find_one({"_id": account_id}, {"identities_version": 1})
    if not _room(await _identities(d, account_id)):
        raise MethodRefused(CAP)
    ident_id = f"email_otp:{email}"
    try:
        await d.identity_identities.insert_one({"_id": ident_id, "provider": "email_otp", "subject": email, "email": email,
                                                "account_id": account_id, "created_at": datetime.now(timezone.utc),
                                                "added_as": "backup"})
    except DuplicateKeyError:
        raise MethodRefused(CANT_ADD) from None
    if not await _bump(d, account_id, acc.get("identities_version", 0), "identity.method_added"):  # a concurrent add or remove won: undo ours
        await d.identity_identities.delete_one({"_id": ident_id, "account_id": account_id})
        raise MethodRefused(BUSY)


async def remove_method(d, account_id: str, mid: str) -> bool:
    """False when the method isn't this account's (the caller answers the canonical 404)."""
    acc = await d.identity_accounts.find_one({"_id": account_id}, {"identities_version": 1, "email": 1})
    ids = await _identities(d, account_id)
    target = next((i for i in ids if method_id(i["_id"]) == mid), None)
    if target is None:
        return False
    if len(ids) <= 1:
        raise MethodRefused(LAST)
    await d.identity_identities.delete_one({"_id": target["_id"], "account_id": account_id})
    if not await _bump(d, account_id, acc.get("identities_version", 0), "identity.method_removed"):  # a concurrent change won: put ours back
        await d.identity_identities.insert_one(target)
        raise MethodRefused(BUSY)
    if target.get("email") and target["email"] == acc.get("email"):  # the account's display email moves to a remaining email
        other = next((i["email"] for i in ids if i["_id"] != target["_id"] and i["provider"] == "email_otp"), None)
        await d.identity_accounts.update_one({"_id": account_id}, {"$set": {"email": other}} if other else {"$unset": {"email": ""}})
    return True
