"""The reporting hook (Tribe 18 P1, REQ-104; D-63). Moderation is not built yet. Block never removes the ability to
report the other person, so this stays true whatever the relationship is. Moderation replaces it later."""
from __future__ import annotations


def can_report(viewer: str, subject: str) -> bool:
    return bool(viewer) and bool(subject) and viewer != subject
