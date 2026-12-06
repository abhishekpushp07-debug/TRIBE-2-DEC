# Tribe 13 P1 · CS-163 freeze (written before any edit)

Base: T12-C1 close-out `43fabda`. One commit for the pocket.

## Scope (REQ-1..REQ-5, REQ-13; JRN-1, JRN-2, JRN-3, JRN-9, JRN-10; Q-1, Q-5, Q-6)
- New `backend/modules/platform_events/`:
  - `producer.py`: one function turns an owning module's field update into one update pipeline that also appends
    `{event_id (evt_ + ULID), type, entity_id, rev, at}` to `pending_events` and raises `relay_fence` to the
    current lease fence (D-44, the Tribe 3 single-document design). No transaction.
  - `relay.py`: the fenced relay (lease with a rising fence, fence floor at grant, claim and clear only under the
    holder's fence) into `events_outbox`, whose `_id` is the `event_id` (unique). Plus a CLI used to `kill -9` a
    real relay process between copy and clear (test databases only).
  - `worker.py`: the in-process loop behind `platform.events_workers`, under the lease. It never touches a request.
  - `migrations.py`: read adapters for `events_outbox` and `events_leases` (schema_v 0).
- Identity appends, with no change to any answer:
  - `accounts._bump` (method added or removed): `identity.method_added` / `identity.method_removed`, rev =
    the new `identities_version`.
  - `security.lock` / `security.unlock`: `identity.account_locked` / `identity.account_unlocked`, rev = the new
    `security_version`.
  - `identity/migrations.py`: one index migration, the sparse `pending_events` index the relay scan uses
    (the collection is owned by identity, so only identity may declare it).
- `platform_flags/registry.py`: `platform.events_workers` (server-only, default off; preview on by an environment
  rule, production off), REGISTRY_VERSION 8.
- `server.py`: one startup hook.
- `backend/tests/test_t13_p1_outbox.py`, flag-list tests that enumerate preview-on keys, and `docs/`.

## Not touched
- `modules/platform_probe/outbox.py` (the Tribe 3 proof), every route, the UI, `frontend/`, `mobile/`.
- `routes_digest` stays `sha256:640c1631…787fed`; `/api/openapi.json` and `docs/contracts/openapi.json` stay at parity.
- P2 (consumers, receipts) and P3 (security notice) are not started.

## Impact list
- Every reader of `identity_accounts` documents: the new fields `pending_events` and `relay_fence` are never read
  outside `platform_events`; identity readers use projections or `Account.from_mongo`, which ignore them.
- Flags readers of the registry (`/api/v1/flags` payload, candidate manifest): one more key, version 8.
- Schema ledger: one new migration (`identity.0013_index_accounts_pending_events`).
