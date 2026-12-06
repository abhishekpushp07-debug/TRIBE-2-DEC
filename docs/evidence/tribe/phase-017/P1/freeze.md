# Tribe 17 P1 (CS-019): freeze: what changed

Scope: REQ-85 to REQ-89, JRN-65 to JRN-68, Q-1, Q-7. Backend only; no mobile change (P2 starts the Expo screens).

## New `backend/modules/policy/` (a shared contract)
- `lattice.py`: `Level`; the six typed scopes (`OwnerScope`, `RecipientsScope`, `CampusScope`, `TribeScope`,
  `InvitedCampusesScope`, `PublicScope`); `narrowest`, `to_doc`, `from_doc`, `UnknownAudience`.
- `decide.py`:
  - `Viewer`, `Subject`, `FieldAudience`, `Decision`;
  - `decide` (pure);
  - `may_set` (the write side: selectable kinds, Public eligibility and assent);
  - `is_public`.
- `providers.py`:
  - the membership, relationship and eligibility protocols;
  - the real providers, which return "none";
  - `use` (fixtures);
  - `viewer` and `owner_facts`, which resolve facts once per read.
- `gate.py`: the policy gate (AST), with `docs/contracts/policy_allowlist.json`.

## New `backend/modules/profile/`
- `migrations.py`: collection `profile_records`. Index `profile.0001_index_records_pending_events` (sparse) is
  for the relay.
- `text.py`: the REQ-86 text rules.
- `store.py`: `view`, `get`, `patch` (one compare-and-set on `profile_rev` plus the outbox event), `subject`, and
  `read_for` (every read goes through `policy.decide` on the current document).
- `routes.py`: `GET` and `PATCH /api/v1/profile/me`, behind `profile.cards`. They use T11 idempotency
  (`profile.me.patch`), the `protected` budget class and T12 problems.

## Registry entries, the contract and wiring
- `platform_flags/registry.py`: `profile.cards` (Tribe 17, audience `test`). Registry version 12.
- `platform_contracts/registry.py`: `profile.changed` v1, producer `profile`, `ids_only`, 90 days, no consumer.
- `platform_events/producer.py`: `TYPES` gains `profile.changed`. `relay.py`: `SOURCES` gains `profile_records`.
- `server.py`: includes the profile router.
- `docs/contracts/openapi.json`: + `/api/v1/profile/me` (get, patch). `docs/contracts/events.json`: +
  `profile.changed`. `docs/contracts/direct_access_allowlist.json`: + `platform_events->profile_records` (the
  outbox relay, as for storage).
- `tests/harness/added_routes.py`: + `/api/v1/profile/me`.

## Tests
- New: `tests/test_t17_p1_policy_profile.py`.
- Updated for the approved additions only:
  - `tests/worker_db.py` (the profile client);
  - `tests/test_t10_p1_schema.py` (migration prefixes);
  - `tests/test_t13_p1_outbox.py` (flags v12);
  - `tests/test_t15_p1_contracts.py` (producer `profile`);
  - `tests/test_tribe5_flags_api.py` (+ `profile.cards`);
  - `e1_tests/test_tscheck_t10_ledger_registry.py` (25 migrations);
  - `e1_tests/test_tscheck_t13_jrn10_regression.py` and `e1_tests/test_tscheck_t16_jrn64_regression.py` (the new
    digest; the base digest without the storage and profile routes is unchanged).

## Docs
- New `docs/policy/audience-policy.md`.
