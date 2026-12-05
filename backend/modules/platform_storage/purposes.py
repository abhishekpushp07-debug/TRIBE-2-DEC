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
    # T16 P4 (REQ-76/77): per user per UTC day; global per purpose per UTC day; the anomaly baseline floor
    user_served_per_day: int = 200 * MB
    global_put_per_day: int = 2048 * MB
    global_served_per_day: int = 20480 * MB
    anomaly_floor_per_hour: int = 50 * MB
    # T16 P6 (REQ-80): disposal after a revoke (abuse/safety review grace) and after an owner restriction/erasure
    revoked_retention_days: int = 30
    restricted_retention_days: int = 7


PURPOSES: dict[str, Purpose] = {
    # avatar: 200 MB a day per user is about 40 full-size (5 MB) avatar views, or thousands at typical sizes
    "avatar": Purpose("avatar", ("image/jpeg", "image/png", "image/webp"), 5 * MB, 20),
}
MAX_BYTES = max(p.max_bytes for p in PURPOSES.values())  # the upload body budget's byte limit
EXTENSIONS = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


async def owner_only(d, actor: str, asset: dict) -> bool:
    return asset.get("owner") == actor


# T16 P2 (REQ-70): who may be granted a read, per purpose: `async (db, actor, asset) -> bool`, read live at every
# grant and every use. Tribe 17 widens `avatar` here (for example to signed-in viewers), and nowhere else.
AUDIENCE = {"avatar": owner_only}
assert set(AUDIENCE) == set(PURPOSES), "every purpose needs an audience rule"


def sniff(head: bytes) -> str | None:
    """The image type the bytes themselves say, or None."""
    if head[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if head[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    return None
