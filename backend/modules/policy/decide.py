"""`decide(viewer, subject, field)`: the one audience decision (REQ-85, DR S01). Pure: no I/O, no clock, no
globals, so it is fast (Q-7) and a caller can never cache permission in it.

The caller resolves the facts first through the providers (`policy.providers.context`): who the viewer is
(campus, Tribe, relationship to the owner, age and market) and the owner's facts (campus, Tribe, public
eligibility). The subject is built from the current stored document on every read, never from a cached card
(REQ-88). A denial is final; the caller returns zero bytes for that field.
"""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field

from .lattice import (CampusScope, InvitedCampusesScope, Level, OwnerScope, PublicScope, RecipientsScope, Scope,
                      TribeScope, level)


@dataclass(frozen=True)
class Viewer:
    account_id: str | None = None  # None: a signed-out guest
    campus_id: str | None = None
    campus_active: bool = False
    campus_verified: bool = False
    tribe_id: str | None = None
    relation: str = "none"  # to the subject's owner: none | contact | blocked | muted
    recipient_lists: frozenset[str] = frozenset()  # the owner's recipient lists this viewer is on
    age: str = "unknown"  # unknown | adult | minor
    market: str = "ok"  # ok | restricted
    eligibility_expired: bool = False
    client: str = "current"  # current | old


@dataclass(frozen=True)
class FieldAudience:
    scope: Scope
    public_assent: bool = False


@dataclass(frozen=True)
class Subject:
    owner_id: str
    fields: Mapping[str, FieldAudience]
    epoch: int = 0
    state: str = "active"  # active | closed | closing | erased | hidden (T19 P3a-2: moderation-hidden)
    owner_campus_id: str | None = None
    owner_tribe_id: str | None = None
    owner_public_eligible: bool = False
    requires: frozenset[str] = field(default_factory=frozenset)  # e.g. {"adult"}; a profile requires nothing


@dataclass(frozen=True)
class Decision:
    allow: bool
    reason: str


def _d(allow: bool, reason: str) -> Decision:
    return Decision(allow, reason)


def decide(viewer: Viewer, subject: Subject, field_name: str) -> Decision:
    fa = subject.fields.get(field_name)
    if fa is None:
        return _d(False, "unknown_field")
    owner = viewer.account_id is not None and viewer.account_id == subject.owner_id
    if subject.state == "hidden" and owner:  # T19 P3a-2 (REQ-137): the member still sees their own hidden profile
        return _d(True, "owner")
    if subject.state != "active":
        return _d(False, "unavailable")
    if owner:
        return _d(True, "owner")
    if viewer.relation in ("blocked", "muted"):
        return _d(False, viewer.relation)
    if "adult" in subject.requires and (viewer.age != "adult" or viewer.eligibility_expired):
        return _d(False, "age")
    if "open_market" in subject.requires and viewer.market != "ok":
        return _d(False, "restricted_market")
    scope = fa.scope
    lvl = level(scope)
    if lvl == Level.PUBLIC:
        if not subject.owner_public_eligible:
            return _d(False, "public_ineligible")
        if not fa.public_assent:
            return _d(False, "public_no_assent")
        return _d(True, "public")
    if viewer.account_id is None:
        return _d(False, "not_in_audience")
    if isinstance(scope, RecipientsScope) and scope.list_id in viewer.recipient_lists:
        return _d(True, "recipient")
    home = scope.campus_id if isinstance(scope, CampusScope) and scope.campus_id else subject.owner_campus_id
    if lvl >= Level.CAMPUS and home is not None and viewer.campus_active and viewer.campus_id == home:
        return _d(True, "campus_member")
    tribe = scope.tribe_id if isinstance(scope, TribeScope) and scope.tribe_id else subject.owner_tribe_id
    if lvl >= Level.TRIBE and tribe is not None and viewer.tribe_id == tribe:
        return _d(True, "tribe_member")
    if isinstance(scope, InvitedCampusesScope) and viewer.campus_verified and viewer.campus_id in scope.campus_ids:
        return _d(True, "invited_campus_member")
    if isinstance(scope, OwnerScope | RecipientsScope | CampusScope | TribeScope | InvitedCampusesScope):
        return _d(False, "not_in_audience")
    return _d(False, "unknown_audience")  # unreachable for the six kinds; a new kind is denied until added


def may_set(scope: Scope, public_assent: bool, owner_public_eligible: bool, selectable: frozenset[str]) -> Decision:
    """The write side: may an owner give a field this audience now? (REQ-86) `selectable`: the kinds the
    calling surface offers in this phase. Public needs the owner's eligibility and explicit assent on the change."""
    if scope.kind not in selectable:
        return _d(False, "audience_unavailable")
    if level(scope) == Level.PUBLIC:
        if not owner_public_eligible:
            return _d(False, "public_ineligible")
        if not public_assent:
            return _d(False, "public_no_assent")
    return _d(True, "allowed")


def is_public(scope: Scope) -> bool:
    return level(scope) == Level.PUBLIC


def staff_visible(fa: FieldAudience) -> bool:
    """T19 P3a-1 (REQ-141, D-72): a safety reviewer holding a live claim on a member's case sees the fields the member
    shares beyond Owner, and never an Owner-only field. Pure, like `decide`: the caller checks the claim first.
    Reason: a reviewer must judge what the member shows to others, and nothing the member kept to themselves."""
    return level(fa.scope) > Level.OWNER


__all__ = ["Decision", "FieldAudience", "Subject", "Viewer", "decide", "may_set", "is_public", "staff_visible"]
