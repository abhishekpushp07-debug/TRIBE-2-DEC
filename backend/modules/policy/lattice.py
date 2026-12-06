"""The audience lattice (source digest A5, D-07), exactly as written, narrowest to widest:

    Owner < Recipients < Campus < Tribe < Verified invited campuses < Public

Every audience is a typed scope reference: one small frozen class per kind, never a polymorphic id. A wider level
includes every narrower one (a Tribe audience also reaches the owner's campus). Public also needs the owner's public
eligibility and their explicit assent (checked in `decide`). Derived items may be stricter, never broader:
`narrowest` gives the most restrictive of several audiences.

Only this package compares levels. Other modules build scopes (`from_doc`, the classes) and call `decide`; the
policy gate (`policy.gate`) fails the build on any audience comparison elsewhere.
"""
from __future__ import annotations

from dataclasses import dataclass
from enum import IntEnum


class Level(IntEnum):
    OWNER = 0
    RECIPIENTS = 1
    CAMPUS = 2
    TRIBE = 3
    INVITED_CAMPUSES = 4
    PUBLIC = 5


@dataclass(frozen=True)
class OwnerScope:
    kind = "owner"


@dataclass(frozen=True)
class RecipientsScope:
    list_id: str  # one of the owner's personal recipient lists (Connections; none exist yet)
    kind = "recipients"


@dataclass(frozen=True)
class CampusScope:
    campus_id: str | None = None  # None: the owner's own campus, resolved at decision time
    kind = "campus"


@dataclass(frozen=True)
class TribeScope:
    tribe_id: str | None = None  # None: the owner's own Tribe
    kind = "tribe"


@dataclass(frozen=True)
class InvitedCampusesScope:
    campus_ids: frozenset[str] = frozenset()
    kind = "invited_campuses"


@dataclass(frozen=True)
class PublicScope:
    kind = "public"


Scope = OwnerScope | RecipientsScope | CampusScope | TribeScope | InvitedCampusesScope | PublicScope
LEVEL: dict[type, Level] = {OwnerScope: Level.OWNER, RecipientsScope: Level.RECIPIENTS, CampusScope: Level.CAMPUS,
                            TribeScope: Level.TRIBE, InvitedCampusesScope: Level.INVITED_CAMPUSES,
                            PublicScope: Level.PUBLIC}
KINDS = {c.kind: c for c in LEVEL}


class UnknownAudience(ValueError):
    pass


def level(scope: Scope) -> Level:
    return LEVEL[type(scope)]


def narrowest(*scopes: Scope) -> Scope:
    """The most restrictive audience (a derived item: comment, reshare). Ties keep the first."""
    return min(scopes, key=level)


def narrowed(before: dict | None, after: dict | None) -> bool:
    """T21 P3 (CS-141, REQ-196): whether a stored audience change can take a viewer away, so it is a revocation: a
    lower level, or the same level with another reference (campus, tribe, list or invited set). An unreadable stored
    audience counts as narrowed (fail safe). A move to a wider level is not a narrowing."""
    try:
        a, b = from_doc(before), from_doc(after)
    except UnknownAudience:
        return True
    return level(b) < level(a) or (level(b) == level(a) and to_doc(a) != to_doc(b))


def to_doc(scope: Scope) -> dict:
    if isinstance(scope, RecipientsScope):
        return {"kind": scope.kind, "list_id": scope.list_id}
    if isinstance(scope, CampusScope | TribeScope):
        ref = scope.campus_id if isinstance(scope, CampusScope) else scope.tribe_id
        return {"kind": scope.kind, **({"ref": ref} if ref else {})}
    if isinstance(scope, InvitedCampusesScope):
        return {"kind": scope.kind, "campus_ids": sorted(scope.campus_ids)}
    return {"kind": scope.kind}


def from_doc(doc: dict | None) -> Scope:
    """A stored audience back to its typed scope. Anything unrecognised raises (and `decide` denies)."""
    kind = (doc or {}).get("kind")
    if kind == "owner":
        return OwnerScope()
    if kind == "recipients" and isinstance(doc.get("list_id"), str):
        return RecipientsScope(doc["list_id"])
    if kind == "campus":
        return CampusScope(doc.get("ref"))
    if kind == "tribe":
        return TribeScope(doc.get("ref"))
    if kind == "invited_campuses" and isinstance(doc.get("campus_ids"), list):
        return InvitedCampusesScope(frozenset(doc["campus_ids"]))
    if kind == "public":
        return PublicScope()
    raise UnknownAudience("unknown audience")
