"""The safety category table, `safety_policy v1` (Tribe 19, REQ-132; D-72). P1 uses only the member-selectable
categories and kinds. P2's triage assigns severity and the clock from this table, and from nothing else."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

VERSION = "safety_policy v1"
KINDS = ("profile", "post", "comment", "message", "media")  # representable now; only `profile` is built (D-72)
BUILT_KINDS = frozenset({"profile"})

# category -> (severity, action clock). `legal_order` is not member-selectable (lane L, Tribe 20 intake).
TABLE: dict[str, tuple[str, timedelta]] = {
    "child_safety": ("S0", timedelta(hours=2)),
    "intimate_imagery": ("S0", timedelta(hours=2)),
    "legal_order": ("L", timedelta(hours=3)),
    "self_harm": ("S1", timedelta(hours=24)),
    "violence_threat": ("S1", timedelta(hours=24)),
    "harassment": ("S2", timedelta(hours=36)),
    "hate": ("S2", timedelta(hours=36)),
    "impersonation": ("S2", timedelta(hours=36)),
    "spam": ("S3", timedelta(days=7)),
    "other": ("S3", timedelta(days=7)),
}
SELECTABLE = tuple(c for c in TABLE if c != "legal_order")
SEVERITY_ORDER = ("S0", "L", "A", "S1", "S2", "S3")  # P2 (REQ-133): the case severity is the first of its reports' here
# REQ-136: the queue view's order. T20 P2a2-1 (REQ-167): lane `A` holds appeal cases; claim next takes it after S0 and L
# (SEVERITY_ORDER), by `due_at`. No report category maps to `A`.
QUEUES = ("L", "S0", "S1", "S2", "S3", "A")

# T19 P3a-2 (REQ-142, REQ-143; D-76): the moderation actions and the fixed reason codes. A staff note (0-500, NFC,
# no control or hidden characters) lives only in the decision log.
ACTIONS = ("dismiss", "remove_avatar", "clear_fields", "hide_profile", "unhide_profile", "escalate",
           "restrict_account")  # T21 P1 (REQ-190)
LEAD_ONLY = ("unhide_profile",)  # T20 H1 (D-86, REQ-157): moderators may hide; restoring stays lead-only
CLOSING = ("dismiss", "remove_avatar", "clear_fields", "hide_profile", "unhide_profile", "preserve",
           "restrict_account")  # escalate stays open
CLEARABLE = {"headline": None, "pronouns": None, "display_name": "Tribe member"}
# T20 P1 (REQ-163; D-86, D-87): a restrictive decision keeps an evidence snapshot; where the avatar is the evidence
# (it is removed, or hidden) its asset gets a T16 `retain` hold, reason `case_evidence`, until the appeal window
# closes + 30 days. A retain hold stops only disposition; reads follow normal policy. `clear_fields` leaves the
# avatar untouched, so it keeps a snapshot without a hold.
RESTRICTIVE = ("remove_avatar", "clear_fields", "hide_profile", "restrict_account")  # T21 P1: noticed, appealable
HOLDING = ("remove_avatar", "hide_profile")
APPEAL_WINDOW, EVIDENCE_GRACE = timedelta(days=14), timedelta(days=30)
APPEAL_CLOCK, STATEMENT_MAX = timedelta(days=7), 1000  # T20 P2a2-1 (REQ-167): an appeal case's clock; statement length
ESCALATE_TO = ("L", "S0")

# T20 P3a-1 (REQ-176-REQ-181; D-86): the legal instruction channel. Intake only through `ops legal intake` by a live
# lead with the `legal` capability; each instruction maps to the one action that applies it (`preserve` exists only
# for legal cases). Every clock is UTC; IST is a display string only.
LEGAL_AUTHORITIES = ("court", "government")
LEGAL_VERIFICATION = ("court_portal", "registered_post", "signed_email", "in_person", "official_letterhead")
LEGAL_INSTRUCTIONS = {"restrict": "hide_profile", "remove_avatar": "remove_avatar", "preserve": "preserve"}
LEGAL_CLOCK, LEGAL_REFERENCE_MAX = timedelta(hours=3), 120
IST = timezone(timedelta(hours=5, minutes=30))


def ist(t: datetime | None) -> str | None:
    """A UTC instant as an IST display string (`2026-12-06 18:30 IST`), whatever the server's zone."""
    if t is None:
        return None
    return (t if t.tzinfo else t.replace(tzinfo=timezone.utc)).astimezone(IST).strftime("%Y-%m-%d %H:%M IST")
def staff_vocab(role: str, legal: dict | None = None) -> dict:
    """T19 P3a-R2 (D-79): what the console may offer, from this one source. The actions are filtered by role (a
    moderator never sees a lead-only action); no account, handle or reporter identity is in it.
    T21 H2 (REQ-187, D-98): for a legal case the server, not the client, maps the instruction: only its one action
    (`LEGAL_INSTRUCTIONS`), only while the instruction is `received`, and no escalation. Same shape (additive)."""
    if legal is not None:
        a = LEGAL_INSTRUCTIONS.get(legal.get("instruction"))
        acts = [a] if a and legal.get("state") == "received" else []
        return {"reason_codes": list(REASON_CODES), "actions": acts,
                "clearable_fields": [], "escalate_lanes": [], "restrict_capabilities": [], "restrict_durations": [],
                "action_reasons": {x: list(REASON_CODES) for x in acts}}
    from modules import trust  # noqa: PLC0415 - T21 P1: the registry owns the capability keys and durations
    acts = [a for a in ACTIONS if role == "lead" or a not in LEAD_ONLY]
    return {"reason_codes": list(REASON_CODES), "actions": acts,
            "clearable_fields": list(CLEARABLE), "escalate_lanes": list(ESCALATE_TO),
            "restrict_capabilities": list(trust.RESTRICTABLE), "restrict_durations": list(trust.DURATIONS),
            "action_reasons": {x: reasons_for(x) for x in acts}}  # T21 P4c (D-109): additive, per action


# T20 P2a2-2 (REQ-171): an appeal reviewer upholds or reverses; the reason codes are the same fixed list.
APPEAL_DECISIONS = ("uphold", "reverse")


def appeal_vocab() -> dict:
    """What the appeal case page may offer, from this one source."""
    return {"decisions": list(APPEAL_DECISIONS), "reason_codes": list(REASON_CODES)}


REASON_CODES = ("no_violation", "harassment", "hate", "sexual_content", "child_safety", "self_harm", "violence",
                "impersonation", "spam", "privacy", "legal", "needs_senior_review", "other")
# T21 P4c (D-109): the one per-action reason map. Restricting an account for "no violation", "needs senior review"
# or "legal" contradicts itself (a legal instruction never maps to `restrict_account`: `LEGAL_INSTRUCTIONS`), so those
# are not reasons for it; every other action keeps the full list (narrowing them is an audit item).
NOT_REASONS_FOR = {"restrict_account": ("no_violation", "needs_senior_review", "legal")}


def reasons_for(action: str) -> list[str]:
    """The reason codes this action allows on a non-legal case, in `REASON_CODES` order."""
    return [r for r in REASON_CODES if r not in NOT_REASONS_FOR.get(action, ())]
