"""`policy.filter_candidates(viewer, items)` (Tribe 18 P2, REQ-109): the final filter of every list response.

Whatever produced a page (a query, a cache, a page fetched with an old cursor from before a block or mute), it passes
through here last. An item goes when its author is blocked either way with the viewer, or muted by the viewer now
(read-time expiry), or closing (T18 P3a: a deletion is pending). The facts come from the relationship provider in one lookup per page, never per item.
"""
from __future__ import annotations

from collections.abc import Callable, Sequence
from typing import TypeVar

from . import providers

T = TypeVar("T")


def _author(item) -> str:
    return item["author_id"]


async def filter_candidates(viewer_id: str | None, items: Sequence[T], author: Callable[[T], str] = _author,
                            p: providers.Providers | None = None) -> list[T]:
    if not viewer_id or not items:
        return list(items)
    rel = (p or providers.current()).relationship
    authors = frozenset(author(i) for i in items) - {viewer_id}
    find = getattr(rel, "hidden", None)
    hidden = await find(viewer_id, authors) if find and authors else frozenset()
    hidden |= await (p or providers.current()).lifecycle.closing_among(authors - hidden) if authors else frozenset()
    hidden |= await providers.hidden_among(authors - hidden, p) if authors else frozenset()  # T19 P3a-2
    return [i for i in items if author(i) not in hidden]
