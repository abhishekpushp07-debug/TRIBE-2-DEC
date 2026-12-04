"""The purpose registry and content sniffing (Tribe 16 P1, REQ-65, REQ-66, Q-2).

A purpose fixes what may be uploaded for it: the content types, the size cap and the per-user quota. The declared
type is checked against the file's own magic bytes; the type the client claims is never trusted alone (P0: the
provider stores whatever it is told).
"""
from __future__ import annotations

from dataclasses import dataclass

MB = 1024 * 1024


@dataclass(frozen=True)
class Purpose:
    key: str
    types: tuple[str, ...]
    max_bytes: int
    daily_quota: int  # reservations per user per rolling 24 hours


PURPOSES: dict[str, Purpose] = {
    "avatar": Purpose("avatar", ("image/jpeg", "image/png", "image/webp"), 5 * MB, 20),
}
MAX_BYTES = max(p.max_bytes for p in PURPOSES.values())  # the upload body budget's byte limit


def sniff(head: bytes) -> str | None:
    """The image type the bytes themselves say, or None."""
    if head[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if head[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    return None
