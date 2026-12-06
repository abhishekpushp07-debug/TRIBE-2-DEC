"""trust: schema migrations (Tribe 21 P1, CS-139).

- `trust_restrictions`: one row per `restrict_account` decision (`_id` = decision ID): account, capabilities,
  duration, `until`, reason, case, staff, `lifted_at`. `trust.check` reads an account's rows still standing.
- `trust_restriction_heads`: one row per account (`_id`): the decision that stands now and its `until` (the CAS that
  lets one of two concurrent restrictions apply).
- `trust_abuse_signals`: one IDs-only row per kind and account, counted over a rolling 24 h (T21 P2).
- `trust_revocations` (T21 P3): the revocation ledger, one row per entry (`rvk_` ID): cause, subjects, scope,
  fields, `at`, and per consumer `applied` and `lag_ms`. Also a relay source (a hide's or erasure's own entry).
"""
from __future__ import annotations

from modules.platform_schema.spec import Index, Migration

COLLECTIONS = ("trust_restrictions", "trust_restriction_heads", "trust_abuse_signals", "trust_revocations")
CURRENT = dict.fromkeys(COLLECTIONS, 0)

MIGRATIONS = (
    Migration(id="trust.0001_index_restrictions_by_account", kind="index", collection="trust_restrictions",
              description="trust.check: an account's standing restrictions",
              index=Index(keys=(("account", 1), ("until", -1)), options={"name": "by_account"}),
              probe={"filter": {"account": "$hot", "lifted_at": None}, "hot": "account", "sort": {"until": -1},
                     "limit": 20, "projection": {"until": 1}}),
    Migration(id="trust.0002_index_signals_by_account", kind="index", collection="trust_abuse_signals",
              description="review: an account's abuse signals",
              index=Index(keys=(("account", 1), ("first_at", -1)), options={"name": "by_account"}),
              probe={"filter": {"account": "$hot"}, "hot": "account", "sort": {"first_at": -1}, "limit": 20,
                     "projection": {"_id": 1}}),
    # T21 P3: the events relay reads ledger rows with pending events (relay.SOURCES), as profile.0001 does
    Migration(id="trust.0003_index_revocations_pending_events", kind="index", collection="trust_revocations",
              description="the events relay: revocation entries with pending events",
              index=Index(keys=(("pending_events.event_id", 1),), options={"name": "pending_events", "sparse": True}),
              probe={"filter": {"pending_events.event_id": {"$exists": True}}, "sort": {"_id": 1}, "limit": 200,
                     "projection": {"_id": 1, "pending_events": 1}}),
    # T21 P3 (REQ-197): ops status reads the most recently applied entries for the lag percentiles
    Migration(id="trust.0004_index_revocations_applied", kind="index", collection="trust_revocations",
              description="ops status: the recently applied revocation entries (lag p50/p95)",
              index=Index(keys=(("applied.revocation_fanout", -1),), options={"name": "applied_fanout",
                                                                             "sparse": True}),
              probe={"filter": {"applied.revocation_fanout": {"$exists": True}},
                     "sort": {"applied.revocation_fanout": -1}, "limit": 200,
                     "projection": {"lag_ms.revocation_fanout": 1}}),
)
