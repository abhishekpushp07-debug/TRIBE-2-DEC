"""The real relationship provider (Tribe 18 P1, REQ-102; P2 adds `hidden` and `mute`, REQ-109). It replaces policy's "none" provider when this module is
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

    async def hidden(self, viewer_id: str, authors: frozenset[str]) -> frozenset[str]:
        """T18 P2: blocked either way, or muted by the viewer (viewer-only; never changes the author's view)."""
        return await store.hidden(store.db(), viewer_id, authors)

    async def mute(self, viewer_id: str | None, owner_id: str) -> dict | None:
        """T18 P2: the viewer's own active mute of the owner, for the viewer's card marker only."""
        doc = await store.muted(store.db(), viewer_id, owner_id)
        return None if doc is None else {"until": doc.get("until")}


def install() -> None:
    providers.REAL.relationship = Blocks()
