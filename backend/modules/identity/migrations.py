"""Identity's migrations and read adapters (Tribe 10, REQ-2, REQ-3, REQ-7). Only identity declares these.

- `FIELDS`: the known shape at T9-C1 (`1dd00be`), so the expand check can refuse a type change (REQ-4).
- `CURRENT` and `UPGRADES`: one read adapter per owned collection. A missing `schema_v` is read as 0, and an older
  document is lifted to the current shape in memory.
- `MIGRATIONS`: the indexes the app already creates at start (`accounts.ensure_indexes`, `sessions.ensure_indexes`)
  are adopted as baseline records. They are never rebuilt, and app-start creation keeps working unchanged.
- **identity_accounts v1 (P2, D-39 §2):** the values Tribe 9 only implied by "missing = 0" become explicit:
  `security_state`, `security_version`, `identities_version`, plus `schema_v`.
  - New accounts are written in v1 (`accounts.resolve_or_create`).
  - The backfill lifts v0 documents in place.
  - The read adapter lifts any v0 document in memory, so readers keep "missing = default" until a contract.
"""
from __future__ import annotations

from modules.platform_schema.spec import Field, Index, Migration, upgrade

S, I, D = "string", "int", "date"
FIELDS = {
    "identity_accounts": {"primary_identity": S, "email": S, "age_state": S, "policy_epoch": I, "created_at": D,
                          "security_state": S, "security_version": I, "lock_reason": S, "identities_version": I},
    "identity_identities": {"provider": S, "subject": S, "email": S, "account_id": S, "created_at": D, "added_as": S},
    "identity_sessions": {"account_id": S, "device": S, "created_at": D, "last_used_at": D, "revoked_at": D,
                          "revoke_reason": S, "label": S},
    "identity_tokens": {"kind": S, "session_id": S, "account_id": S, "issued_at": D, "expires_at": D, "used_at": D},
}
COLLECTIONS = ("identity_accounts", "identity_identities", "identity_sessions", "identity_tokens", "identity_tickets",
               "identity_otp", "identity_otp_requests", "identity_audit", "identity_deletions")  # T18 P3a
CURRENT = {**dict.fromkeys(COLLECTIONS, 0), "identity_accounts": 1}
ACCOUNT_V1_DEFAULTS = {"security_state": "ACTIVE", "security_version": 0, "identities_version": 0}


def _account_v0_to_v1(doc: dict) -> dict:
    return {**doc, **{k: v for k, v in ACCOUNT_V1_DEFAULTS.items() if doc.get(k) is None}}


UPGRADES: dict[str, dict] = {**{c: {} for c in COLLECTIONS}, "identity_accounts": {0: _account_v0_to_v1}}
# The same lift, as one atomic update computed from the current document: a value a live writer set always stays.
ACCOUNT_V1_PIPELINE = ({"$set": {**{k: {"$ifNull": [f"${k}", v]} for k, v in ACCOUNT_V1_DEFAULTS.items()},
                                 "schema_v": 1}},)


def read(collection: str, doc: dict | None) -> dict | None:
    """The read adapter for an identity collection: callers always see the current shape (REQ-3)."""
    return upgrade(doc, UPGRADES[collection], CURRENT[collection])


def _baseline(n: int, slug: str, collection: str, keys, **options) -> Migration:
    return Migration(id=f"identity.{n:04d}_{slug}", kind="index", collection=collection, baseline=True,
                     description=f"adopt the app-start index on {collection} {[k for k, _ in keys]}",
                     index=Index(keys=tuple(keys), options=options))


MIGRATIONS = (
    _baseline(1, "baseline_accounts_primary_identity", "identity_accounts", [("primary_identity", 1)], unique=True),
    _baseline(2, "baseline_accounts_email", "identity_accounts", [("email", 1)], unique=True,
              partialFilterExpression={"email": {"$type": "string"}}),
    _baseline(3, "baseline_identities_account_id", "identity_identities", [("account_id", 1)]),
    _baseline(4, "baseline_tokens_expires_at", "identity_tokens", [("expires_at", 1)], expireAfterSeconds=0),
    _baseline(5, "baseline_tokens_session_id", "identity_tokens", [("session_id", 1)]),
    _baseline(6, "baseline_sessions_account_id", "identity_sessions", [("account_id", 1)]),
    _baseline(7, "baseline_tickets_expires_at", "identity_tickets", [("expires_at", 1)], expireAfterSeconds=0),
    _baseline(8, "baseline_otp_expires_at", "identity_otp", [("expires_at", 1)], expireAfterSeconds=0),
    _baseline(9, "baseline_otp_requests_at", "identity_otp_requests", [("at", 1)], expireAfterSeconds=3600),
    Migration(id="identity.0010_accounts_explicit_versions", kind="expand", collection="identity_accounts", v_from=0,
              v_to=1, description="make security_state, security_version and identities_version explicit; add schema_v",
              adds=(Field("schema_v", "int", 0), Field("security_state", "string", "ACTIVE"),
                    Field("security_version", "int", 0), Field("identities_version", "int", 0))),
    Migration(id="identity.0011_backfill_accounts_v1", kind="backfill", collection="identity_accounts", v_from=0,
              v_to=1, description="lift every v0 account to v1 in _id windows; live writes win",
              compute=ACCOUNT_V1_PIPELINE),
    # P3 (REQ-14): the Devices list query (devices.list_devices) filters live sessions of one account and sorts by
    # last use, newest first. No code hints this index: the query is correct with or without it (REQ-16).
    Migration(id="identity.0012_index_sessions_devices_list", kind="index", collection="identity_sessions",
              description="the Devices list: live sessions of one account, newest first",
              index=Index(keys=(("account_id", 1), ("revoked_at", 1), ("last_used_at", -1), ("_id", -1)),
                          options={"name": "devices_list"}),
              probe={"filter": {"account_id": "$hot", "revoked_at": None, "last_used_at": {"$type": "date"}},
                     "sort": {"last_used_at": -1, "_id": -1}, "limit": 51, "hot": "account_id",
                     "projection": {"_id": 1, "device": 1, "label": 1, "created_at": 1, "last_used_at": 1}}),
    # Tribe 13 P1 (CS-163): the events relay finds accounts with pending events. Sparse, and the relay drops the
    # emptied array, so the index holds pending accounts only. The relay is correct without it.
    Migration(id="identity.0013_index_accounts_pending_events", kind="index", collection="identity_accounts",
              description="the events relay: accounts with pending events",
              index=Index(keys=(("pending_events.event_id", 1),), options={"name": "pending_events", "sparse": True}),
              probe={"filter": {"pending_events.event_id": {"$exists": True}}, "sort": {"_id": 1}, "limit": 200,
                     "projection": {"_id": 1, "pending_events": 1}}),
    # T18 P3a (REQ-111): the events relay reads deletion documents with pending notices (relay.SOURCES)
    Migration(id="identity.0014_index_deletions_pending_events", kind="index", collection="identity_deletions",
              description="the events relay: deletion requests and cancels with pending events",
              index=Index(keys=(("pending_events.event_id", 1),), options={"name": "pending_events", "sparse": True}),
              probe={"filter": {"pending_events.event_id": {"$exists": True}}, "sort": {"_id": 1}, "limit": 200,
                     "projection": {"_id": 1, "pending_events": 1}}),
)
