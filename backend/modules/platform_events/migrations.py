"""Tribe 13 P1: the event platform's own collections and their read adapters (D-39 §1, schema_v 0).

- `events_outbox`: one document per delivered event, `_id` = `event_id` (unique, so a re-insert is a no-op).
- `events_leases`: the relay lease and its fence.
The relay's scan index lives on the owner's collection, so the owner declares it (`identity.0013`).
"""
from __future__ import annotations

from modules.platform_schema.spec import upgrade

COLLECTIONS = ("events_outbox", "events_leases")
CURRENT = dict.fromkeys(COLLECTIONS, 0)
UPGRADES: dict[str, dict] = {c: {} for c in COLLECTIONS}
MIGRATIONS = ()


def read(collection: str, doc: dict | None) -> dict | None:
    return upgrade(doc, UPGRADES[collection], CURRENT[collection])
