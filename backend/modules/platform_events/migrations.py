"""Tribe 13 P1: the event platform's own collections and their read adapters (D-39 §1, schema_v 0).

- `events_outbox`: one document per delivered event, `_id` = `event_id` (unique, so a re-insert is a no-op).
- `events_leases`: the relay lease and its fence.
- `events_receipts` (P2): one receipt per `(consumer, event_id)`, `_id` = `"<consumer>:<event_id>"` (unique).
- `events_staged` (P3): an attempt's staged output, `_id` = `"<task>@<slot>#<fence>"`. It is short-lived: deleted on
  publish or on rejection.
- `events_control` (P3): the operator's pause state per task kind.
- `events_replay_runs` (T14 P1): the isolated view of a replay's dry run, its checkpoint and its results.
- `events_restrictions` (T14 P1): the per-entity restriction watermark.
- `events_dlq` (T14 P2): dead letters, `_id` = `"<consumer>:<event_id>"`. It holds IDs, the type, a reason and
  attempts only.
The relay's scan index lives on the owner's collection, so the owner declares it (`identity.0013`).
"""
from __future__ import annotations

from modules.platform_schema.spec import Index, Migration, upgrade

COLLECTIONS = ("events_outbox", "events_leases", "events_receipts", "events_staged", "events_control",
               "events_replay_runs", "events_restrictions", "events_dlq")
CURRENT = dict.fromkeys(COLLECTIONS, 0)
UPGRADES: dict[str, dict] = {c: {} for c in COLLECTIONS}
MIGRATIONS = (
    # P2: the consumer's scan, its open rows in order per entity by rev (consumer.consume_once)
    Migration(id="platform_events.0001_index_outbox_todo", kind="index", collection="events_outbox",
              description="a consumer's open outbox rows, in order per entity by rev",
              index=Index(keys=(("todo", 1), ("entity_id", 1), ("rev", 1)), options={"name": "consumer_todo"}),
              probe={"filter": {"todo": "security_notice"}, "sort": {"entity_id": 1, "rev": 1}, "limit": 200,
                     "projection": {"entity_id": 1, "type": 1, "rev": 1}}),
    # P2: the preview send budget counts a consumer's provider calls in the last hour
    Migration(id="platform_events.0002_index_receipts_called_at", kind="index", collection="events_receipts",
              description="a consumer's provider calls in a time window",
              index=Index(keys=(("consumer", 1), ("called_at", 1)), options={"name": "consumer_calls"}),
              probe={"filter": {"consumer": "security_notice", "called_at": {"$exists": True}},
                     "sort": {"called_at": 1}, "limit": 50, "projection": {"_id": 1}}),
    # T14 P1: a replay's window scan (replay.plan)
    Migration(id="platform_events.0003_index_outbox_at", kind="index", collection="events_outbox",
              description="outbox rows in a time window, for a limited replay",
              index=Index(keys=(("at", 1),), options={"name": "outbox_at"}),
              probe={"filter": {"at": {"$exists": True}}, "sort": {"at": 1}, "limit": 200,
                     "projection": {"_id": 1, "at": 1}}),
)


def read(collection: str, doc: dict | None) -> dict | None:
    return upgrade(doc, UPGRADES[collection], CURRENT[collection])
