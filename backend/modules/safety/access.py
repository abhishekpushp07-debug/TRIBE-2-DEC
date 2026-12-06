"""Staff access decisions (Tribe 20 P1, CS-136; REQ-160, REQ-164; D-86).

`decide(staff, case, purpose, now)` is the one pure function behind every staff read of a case and its evidence.
It is given the caller's grant as read on this request (`staff.live_grant`, never cached) and the case as read now,
so a revoked grant, a lost claim or a changed scope applies to the very next use. It returns only True or False:
every refusal becomes the canonical 404, so a caller who knows a stable case ID learns nothing.

- **role:** `moderator` or `lead`; the `legal` capability is a grant field (`capabilities: ["legal"]`), lead only.
- **purpose:** `review` (a report case), `appeal_review` (an appeal case, Tribe 20 P2) or `legal` (the capability).
- **assignment:** the caller's live claim on the open case.
- **independence (T20 P2a2-2):** a staff ID in the case's `excluded_staff` (an appeal's original decider and
  everyone who decided, read or claimed the original case) is refused for every purpose; a `lead_only` case
  (an appeal escalated by a refused reversal) admits leads only.
- **scope:** `platform`, `campus:<id>` or `tribe:<id>`, matched against the case's `locality` (`{campus, tribe}`).
  Only `platform` is granted through the ops command line until campuses exist (Tribe 23); the other two are proven
  by fixtures (D-86).
"""
from __future__ import annotations

from datetime import datetime, timezone

ROLES = ("moderator", "lead")
PURPOSES = ("review", "appeal_review", "legal")
CASE_KIND = {"review": "report", "appeal_review": "appeal"}  # `legal` reads any kind, for the capability holder


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def parse_scope(scope) -> tuple[str, str | None] | None:
    """`platform`, `campus:<id>` or `tribe:<id>`; None for anything else."""
    if scope == "platform":
        return ("platform", None)
    if isinstance(scope, str) and scope.count(":") == 1:
        kind, ident = scope.split(":")
        if kind in ("campus", "tribe") and ident:
            return (kind, ident)
    return None


def in_scope(scope, locality: dict | None) -> bool:
    s = parse_scope(scope)
    if s is None:
        return False
    return s[0] == "platform" or (locality or {}).get(s[0]) == s[1]


def decide(staff: dict | None, case: dict | None, purpose: str, now: datetime) -> bool:
    if not staff or not case or staff.get("role") not in ROLES or purpose not in PURPOSES:
        return False
    if staff.get("_id") in (case.get("excluded_staff") or []):
        return False  # T20 P2a2-2 (REQ-170): an appeal is never for the original decider or anyone who acted on it
    if case.get("lead_only") and staff["role"] != "lead":
        return False  # an appeal escalated to a lead (REQ-172)
    if purpose == "legal":
        if staff["role"] != "lead" or "legal" not in (staff.get("capabilities") or []):
            return False
    elif case.get("kind", "report") != CASE_KIND[purpose]:
        return False
    claim = case.get("claim") or {}
    if not case.get("open") or claim.get("by") != staff.get("_id") or not claim.get("until") or \
            _utc(claim["until"]) <= now:
        return False
    return in_scope(staff.get("scope"), case.get("locality"))
