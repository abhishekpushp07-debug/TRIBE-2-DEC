"""The reporting hook (Tribe 18 P1, REQ-104; D-63). Moderation is not built yet. Block never removes the ability to
report the other person, so this stays true whatever the relationship is. Moderation replaces it later."""
from __future__ import annotations


def can_report(viewer: str, subject: str) -> bool:
    """T19 P1 (REQ-121): replaced by the safety module's check; this import path stays for existing callers."""
    from modules.safety.store import can_report as safety_can_report  # noqa: PLC0415
    return safety_can_report(viewer, subject)
