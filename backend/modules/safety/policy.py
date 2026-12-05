"""The safety category table, `safety_policy v1` (Tribe 19, REQ-132; D-72). P1 uses only the member-selectable
categories and kinds. P2's triage assigns severity and the clock from this table, and from nothing else."""
from __future__ import annotations

from datetime import timedelta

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
SEVERITY_ORDER = ("S0", "L", "S1", "S2", "S3")  # P2 (REQ-133): the case severity is the first of its reports' here
QUEUES = ("L", "S0", "S1", "S2", "S3")  # REQ-136: the queue view's order
