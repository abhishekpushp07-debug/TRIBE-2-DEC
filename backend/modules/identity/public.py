"""Identity's public read surface for other modules (Tribe 15 P4, CS-220; REQ-48).

Other modules never read identity's collections directly; the direct-access gate (platform_contracts.lineage)
enforces it. This module is the one owned way to look up what a consumer may need.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .migrations import read as _read


@dataclass(frozen=True)
class MainEmail:
    email: str | None = field(repr=False)  # never in a repr, so never in a log line
    security_version: int


async def main_email_for(d, entity_id) -> MainEmail | None:
    """The account's current main email and security version; None if there is no such account."""
    acc = await d.identity_accounts.find_one({"_id": entity_id}, {"email": 1, "security_version": 1})
    if acc is None:
        return None
    acc = _read("identity_accounts", acc) or {}
    return MainEmail(acc.get("email") or None, acc.get("security_version", 0))


async def method_count_for(d, entity_id) -> int:
    """How many sign-in methods (linked identities) the account has now: a count only, no method details."""
    return await d.identity_identities.count_documents({"account_id": entity_id})
