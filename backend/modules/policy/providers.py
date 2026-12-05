"""Provider interfaces the policy reads facts through (D-59).

- membership: a person's campus (active, verified) and Tribe. Real campuses arrive in Tribe 23, Tribes in Tribe 25.
- relationship: the viewer's relationship to an owner (contact, blocked, muted) and the owner's recipient lists
  the viewer is on. Block and mute arrive in Tribe 18, contacts and recipient lists with Connections.
- eligibility: public eligibility (off for everyone until campus verification, Tribe 23; interpreted), age state
  and market.

The real providers return "none" today, so a Campus audience reaches only the owner and Public is never
eligible. Fixture providers live in the tests and the harness and are installed with `use(...)`.
`context` resolves everything a decision needs, once per (viewer, owner); `decide` itself never does I/O.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol

from .decide import Viewer


@dataclass(frozen=True)
class CampusMembership:
    campus_id: str
    active: bool
    verified: bool


@dataclass(frozen=True)
class OwnerFacts:
    campus_id: str | None
    tribe_id: str | None
    public_eligible: bool
    closing: bool = False  # T18 P3a (REQ-111): a deletion is pending; nothing of the account is shown
    erased: bool = False  # T18 P3b-3: the erase register has the account; it dominates every other fact
    moderation_hidden: bool = False  # T19 P3a-2 (REQ-137): hidden by a moderator; closing and erased dominate it


class Membership(Protocol):
    async def campus(self, account_id: str) -> CampusMembership | None: ...
    async def tribe(self, account_id: str) -> str | None: ...


class Relationship(Protocol):
    async def relation(self, owner_id: str, viewer_id: str) -> str: ...
    async def recipient_lists(self, owner_id: str, viewer_id: str) -> frozenset[str]: ...


class Eligibility(Protocol):
    async def public_eligible(self, account_id: str) -> bool: ...
    async def age(self, account_id: str) -> str: ...
    async def market(self, account_id: str) -> str: ...
    async def expired(self, account_id: str) -> bool: ...


class NoMembership:
    async def campus(self, account_id):
        return None

    async def tribe(self, account_id):
        return None


class NoRelationship:
    async def relation(self, owner_id, viewer_id):
        return "none"

    async def recipient_lists(self, owner_id, viewer_id):
        return frozenset()


class NoEligibility:
    async def public_eligible(self, account_id):
        return False

    async def age(self, account_id):
        return "unknown"

    async def market(self, account_id):
        return "ok"

    async def expired(self, account_id):
        return False


class NoLifecycle:
    """T18 P3a: no account is closing. Identity installs the real one (identity.deletion)."""
    async def closing(self, account_id):
        return False

    async def closing_among(self, account_ids):
        return frozenset()

    async def erased(self, account_id):
        return False


class NoModeration:
    """T19 P3a-2: no profile is moderation-hidden. Safety installs the real one (`safety.actions.install`)."""
    async def hidden(self, account_id):
        return False

    async def hidden_among(self, account_ids):
        return frozenset()


@dataclass
class Providers:
    membership: Membership
    relationship: Relationship
    eligibility: Eligibility
    lifecycle: object = field(default_factory=NoLifecycle)  # T18 P3a: closing accounts (a deletion pending)
    moderation: object = field(default_factory=NoModeration)  # T19 P3a-2: moderation-hidden profiles (REQ-137)


REAL = Providers(NoMembership(), NoRelationship(), NoEligibility())
_current = REAL


def current() -> Providers:
    return _current


def use(p: Providers | None) -> None:
    """Install fixture providers (tests, harness); None restores the real ones."""
    global _current
    _current = p or REAL


async def owner_facts(owner_id: str, p: Providers | None = None) -> OwnerFacts:
    p = p or _current
    if await _erased(p, owner_id):  # T18 P3b-3: erased dominates; nothing else is looked up
        return OwnerFacts(None, None, False, True, True)
    c = await p.membership.campus(owner_id)
    return OwnerFacts(c.campus_id if c and c.active else None, await p.membership.tribe(owner_id),
                      bool(await p.eligibility.public_eligible(owner_id)), bool(await p.lifecycle.closing(owner_id)),
                      moderation_hidden=bool(await _hidden(p, owner_id)))


async def _hidden(p: Providers, account_id: str) -> bool:
    f = getattr(getattr(p, "moderation", None), "hidden", None)  # fixture providers may predate the fact
    return bool(await f(account_id)) if f else False


async def hidden_among(account_ids, p: Providers | None = None) -> frozenset:
    """T19 P3a-2: the moderation-hidden accounts among `account_ids`, in one lookup (list filtering)."""
    f = getattr(getattr(p or _current, "moderation", None), "hidden_among", None)
    return frozenset(await f(account_ids)) if f and account_ids else frozenset()


async def _erased(p: Providers, account_id: str) -> bool:
    f = getattr(p.lifecycle, "erased", None)  # fixture lifecycles from before P3b-3 have no erased fact
    return bool(f and await f(account_id))


async def viewer(viewer_id: str | None, owner_id: str, client: str = "current", p: Providers | None = None) -> Viewer:
    p = p or _current
    if viewer_id is None or await _erased(p, viewer_id):  # T18 P3b-3: an erased viewer is nobody (anonymous)
        return Viewer(client=client)
    c = await p.membership.campus(viewer_id)
    return Viewer(account_id=viewer_id, campus_id=c.campus_id if c else None, campus_active=bool(c and c.active),
                  campus_verified=bool(c and c.verified), tribe_id=await p.membership.tribe(viewer_id),
                  relation=await p.relationship.relation(owner_id, viewer_id),
                  recipient_lists=frozenset(await p.relationship.recipient_lists(owner_id, viewer_id)),
                  age=await p.eligibility.age(viewer_id), market=await p.eligibility.market(viewer_id),
                  eligibility_expired=bool(await p.eligibility.expired(viewer_id)), client=client)


async def mute_for(viewer_id: str | None, owner_id: str, p: Providers | None = None) -> dict | None:
    """T18 P2 (REQ-109): the viewer's own active mute of the owner ({until}) or None. Viewer-only: it is shown on the
    viewer's card of the owner and never changes what the owner sees."""
    f = getattr((p or _current).relationship, "mute", None)
    return await f(viewer_id, owner_id) if f and viewer_id else None


async def closing(account_id: str, p: Providers | None = None) -> bool:
    """T18 P3a: is a deletion pending for this account? (block and mute writes to it get the canonical 404)."""
    return bool(await (p or _current).lifecycle.closing(account_id))
