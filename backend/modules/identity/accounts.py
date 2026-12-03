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
        return cls(d["_id"], d.get("email"), d["age_state"], d.get("policy_epoch", 0))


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
    await ensure_indexes(d)
    email = canonical_email(verified_email) if verified_email else None
    if provider == "email_otp":
        subject = email or canonical_email(subject)
    ident_id = f"{provider}:{subject}"
    found = await d.identity_identities.find_one({"_id": ident_id})
    if found:
        return Account.from_mongo(await d.identity_accounts.find_one({"_id": found["account_id"]})), False
    if email:
        acc = await d.identity_accounts.find_one({"email": email})
        if acc:  # REQ-3: same verified email -> same account
            acc_id = await _link(d, ident_id, provider, subject, email, acc["_id"])
            return Account.from_mongo(await d.identity_accounts.find_one({"_id": acc_id})), False
    if not age_confirmed:
        raise AgeRequired()
    doc = {"_id": new_account_id(), "primary_identity": ident_id, "age_state": AGE_DECLARED, "policy_epoch": 0,
           "created_at": datetime.now(timezone.utc)}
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
