"""Tribe 16: the storage module's own collections (schema_v 0). Mongo is the authoritative index (REQ-64).

- `storage_assets`: one document per asset: owner, purpose, state (`reserved` -> `ready`), the declared type and
  size, every path ever written (`attempts`), and the pinned revision with its wrapped data key. It carries its own
  `pending_events` (the T13 outbox, `storage.asset_ready`).
- `storage_grants`: one document per grant, keyed by the grant's sha256; never the grant itself.
- `storage_audit`: reservations, pins and failed stores, with IDs and codes only.
"""
from __future__ import annotations

from modules.platform_schema.spec import Index, Migration, upgrade

COLLECTIONS = ("storage_assets", "storage_grants", "storage_audit", "storage_reconcile", "storage_usage",
               "storage_usage_hourly", "storage_usage_users", "storage_controls", "storage_holds",
               "storage_cases")  # P3, P4, P6
CURRENT = dict.fromkeys(COLLECTIONS, 0)
UPGRADES: dict[str, dict] = {c: {} for c in COLLECTIONS}

MIGRATIONS = (
    # P1 (REQ-65): the per-user daily quota counts a user's reservations for a purpose since a time
    Migration(id="platform_storage.0001_index_assets_owner_purpose", kind="index", collection="storage_assets",
              description="the per-user upload quota: a user's assets for a purpose, newest first",
              index=Index(keys=(("owner", 1), ("purpose", 1), ("created_at", -1)), options={"name": "owner_purpose_created"}),
              probe={"filter": {"owner": "$hot", "purpose": "avatar"}, "hot": "owner", "sort": {"created_at": -1},
                     "limit": 20, "projection": {"_id": 1}}),
    # P1 (REQ-69): the events relay reads assets with pending events (relay.SOURCES), as identity.0013 does
    Migration(id="platform_storage.0002_index_assets_pending_events", kind="index", collection="storage_assets",
              description="the events relay: assets with pending events",
              index=Index(keys=(("pending_events.event_id", 1),), options={"name": "pending_events", "sparse": True}),
              probe={"filter": {"pending_events.event_id": {"$exists": True}}, "sort": {"_id": 1}, "limit": 200,
                     "projection": {"_id": 1, "pending_events": 1}}),
    # P4 (REQ-76): per-user daily usage is kept only 2 days past its day (opaque account id, caps only)
    Migration(id="platform_storage.0003_ttl_usage_users", kind="index", collection="storage_usage_users",
              description="per-user daily storage usage expires 2 days after its day",
              index=Index(keys=(("expires_at", 1),), options={"name": "expires_at_ttl", "expireAfterSeconds": 0}),
              probe={"filter": {"expires_at": {"$exists": True}}, "sort": {"expires_at": 1}, "limit": 100,
                     "projection": {"_id": 1}}),
)


def read(collection: str, doc: dict | None) -> dict | None:
    return upgrade(doc, UPGRADES[collection], CURRENT[collection])
