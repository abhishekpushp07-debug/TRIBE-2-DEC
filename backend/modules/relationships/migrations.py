"""relationships: schema migrations (Tribe 18 P1).

- `relationships_blocks`: one document per unordered pair (`_id` is the pair's opaque ID); `by` holds who blocked.
"""
from __future__ import annotations

from modules.platform_schema.spec import Index, Migration, upgrade

COLLECTIONS = ("relationships_blocks", "relationships_mutes")
CURRENT = dict.fromkeys(COLLECTIONS, 0)
UPGRADES: dict[str, dict] = {c: {} for c in COLLECTIONS}

MIGRATIONS = (
    # REQ-101: the events relay reads blocks with pending events (relay.SOURCES), as profile.0001 does
    Migration(id="relationships.0001_index_blocks_pending_events", kind="index", collection="relationships_blocks",
              description="the events relay: block pairs with pending events",
              index=Index(keys=(("pending_events.event_id", 1),), options={"name": "pending_events", "sparse": True}),
              probe={"filter": {"pending_events.event_id": {"$exists": True}}, "sort": {"_id": 1}, "limit": 200,
                     "projection": {"_id": 1, "pending_events": 1}}),
    # REQ-105: my blocked list, by the opaque pair ID
    Migration(id="relationships.0002_index_blocks_by_account", kind="index", collection="relationships_blocks",
              description="the blocked list: the pairs a member blocked",
              index=Index(keys=(("by.account", 1), ("_id", 1)), options={"name": "by_account"}),
              probe={"filter": {"by.account": "$hot"}, "hot": "by.account", "sort": {"_id": 1}, "limit": 50,
                     "projection": {"_id": 1}}),
    # T18 P2 (REQ-107): my muted list, by the opaque mute ID
    Migration(id="relationships.0003_index_mutes_by_viewer", kind="index", collection="relationships_mutes",
              description="the muted list: a member's own mutes",
              index=Index(keys=(("viewer", 1), ("_id", 1)), options={"name": "by_viewer"}),
              probe={"filter": {"viewer": "$hot"}, "hot": "viewer", "sort": {"_id": 1}, "limit": 50,
                     "projection": {"_id": 1}}),
    # T18 P2 (REQ-108): the optional expired-mute sweeper; expiry itself is evaluated at read time
    Migration(id="relationships.0004_index_mutes_until", kind="index", collection="relationships_mutes",
              description="the expired-mute sweeper",
              index=Index(keys=(("until", 1),), options={"name": "until", "sparse": True}),
              probe={"filter": {"until": {"$ne": None}}, "sort": {"until": 1}, "limit": 500,
                     "projection": {"_id": 1}}),
)


def read(collection: str, doc: dict | None) -> dict | None:
    return upgrade(doc, UPGRADES[collection], CURRENT[collection])
