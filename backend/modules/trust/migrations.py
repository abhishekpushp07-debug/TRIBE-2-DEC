"""trust: schema migrations (Tribe 21 P1, CS-139).

- `trust_restrictions`: one row per `restrict_account` decision (`_id` = decision ID): account, capabilities,
  duration, `until`, reason, case, staff, `lifted_at`. `trust.check` reads an account's rows still standing.
- `trust_restriction_heads`: one row per account (`_id`): the decision that stands now and its `until` (the CAS that
  lets one of two concurrent restrictions apply).
- `trust_abuse_signals`: one IDs-only row per kind, account and UTC day (`<kind>:<account>:<yyyymmdd>`).
"""
from __future__ import annotations

from modules.platform_schema.spec import Index, Migration

COLLECTIONS = ("trust_restrictions", "trust_restriction_heads", "trust_abuse_signals")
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
)
