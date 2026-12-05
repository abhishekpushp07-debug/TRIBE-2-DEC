"""The real relationship provider (Tribe 18 P1, REQ-102). It replaces policy's "none" provider when this module is
imported. `policy.providers.viewer()` calls it once per (viewer, owner) to resolve the fact; `policy.decide` stays
pure and denies `blocked` for every field, in both directions."""
from __future__ import annotations

from modules.policy import providers

from . import store


class Blocks:
    async def relation(self, owner_id: str, viewer_id: str) -> str:
        if not viewer_id or viewer_id == owner_id:
            return "none"
        return "blocked" if await store.blocked(store.db(), owner_id, viewer_id) else "none"

    async def recipient_lists(self, owner_id: str, viewer_id: str) -> frozenset[str]:
        return frozenset()  # recipient lists arrive with Connections


def install() -> None:
    providers.REAL.relationship = Blocks()
