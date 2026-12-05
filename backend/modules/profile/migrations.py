"""Tribe 17 P1: the profile module's own collection (schema_v 0).

- `profile_records`: one document per account (`_id` is the account id). Each field holds its value, its audience as a
  typed scope document (`policy.to_doc`) and, for Public, the time of the owner's assent. `profile_rev` is the
  edit revision, `policy_epoch` the decision epoch (REQ-87/88). It carries its own `pending_events` (the T13
  outbox, `profile.changed`, IDs only).
- `profile_retired_handles` (T18 P3b-2): `{handle, retired_at}`, one per erased profile; unique on `handle`.
"""
from __future__ import annotations

from modules.platform_schema.spec import Index, Migration, upgrade

COLLECTIONS = ("profile_records", "profile_retired_handles")
CURRENT = dict.fromkeys(COLLECTIONS, 0)
UPGRADES: dict[str, dict] = {c: {} for c in COLLECTIONS}

MIGRATIONS = (
    # REQ-87: the events relay reads profiles with pending events (relay.SOURCES), as identity.0013 does
    Migration(id="profile.0001_index_records_pending_events", kind="index", collection="profile_records",
              description="the events relay: profile records with pending events",
              index=Index(keys=(("pending_events.event_id", 1),), options={"name": "pending_events", "sparse": True}),
              probe={"filter": {"pending_events.event_id": {"$exists": True}}, "sort": {"_id": 1}, "limit": 200,
                     "projection": {"_id": 1, "pending_events": 1}}),
    # P2 (REQ-90): a card is looked up by the profile's opaque handle; one handle per profile
    Migration(id="profile.0002_index_records_handle", kind="index", collection="profile_records",
              description="the student card: a profile by its opaque handle",
              index=Index(keys=(("handle", 1),), options={"name": "handle", "unique": True, "sparse": True}),
              probe={"filter": {"handle": "$hot"}, "hot": "handle", "sort": {"_id": 1}, "limit": 1,
                     "projection": {"_id": 1}}),
    # T18 P3b-2 (CS-024): an erased profile's handle is retired for good; `new_handle` checks this set
    Migration(id="profile.0003_index_retired_handles", kind="index", collection="profile_retired_handles",
              description="erasure: retired profile handles, never issued again",
              index=Index(keys=(("handle", 1),), options={"name": "handle", "unique": True}),
              probe={"filter": {"handle": "$hot"}, "hot": "handle", "sort": {"_id": 1}, "limit": 1,
                     "projection": {"_id": 1}}),
)


def read(collection: str, doc: dict | None) -> dict | None:
    return upgrade(doc, UPGRADES[collection], CURRENT[collection])
