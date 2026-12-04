# Tribe 16 P1 (CS-175): freeze: what changed

Scope: REQ-62 to REQ-69, JRN-52 to JRN-55. No UI; mobile and web untouched; identity routes and responses unchanged.

## New: `backend/modules/platform_storage/`
- `crypto.py`: AES-256-GCM envelope. A fresh data key and nonce per object; the data key is wrapped by the storage
  master key (`STORAGE_MASTER_KEY`/`STORAGE_MASTER_KID`; the preview-only file `backend/storage_master.preview.env`,
  mode 0600, gitignored, read only when positively preview). `generate` CLI. Keys never printed or logged.
- `provider.py`: the object-store seam. `Emergent` (async httpx, `/init` storage key in memory, 503 re-mints it) and
  `Fake` (in memory, injectable ConnectTimeouts and latency) for bulk and load runs.
- `purposes.py`: the purpose registry (`avatar`: JPEG/PNG/WebP, 5 MiB, 20 reservations per user per day) and the
  magic-byte sniffer.
- `uploads.py`: reserve, upload, verify, encrypt, put with jittered bounded retries on a new path each try, pin in one
  compare-and-set with `storage.asset_ready` in the same write.
- `routes.py`: `POST /api/v1/storage/uploads`, `PUT /api/v1/storage/uploads/{upload_id}`. In the OpenAPI schema,
  behind `platform.storage_uploads`, `require_actor`, Tribe 11 idempotency (actor scope), Tribe 12 problems.
- `migrations.py`: `platform_storage.0001_index_assets_owner_purpose` (quota), `0002_index_assets_pending_events`
  (relay). Applied by the preview schema runner (both `completed`).

## Changed outside the module (each needed by a P1 requirement)
- `server.py`: one line includes the storage router.
- `platform_api/budgets.py` (REQ-68): the `upload` class: 5 MiB body, `UPLOAD_BODY_DEADLINE` 120 s, class deadline
  200 s, cap 8 per process, taken **before** the body is read (`SLOT_FIRST`). Other classes are byte-for-byte the same
  path (`_admit`).
- `platform_events/producer.py` `TYPES` + `relay.py` `SOURCES` (REQ-69): `storage.asset_ready`, and the relay reads
  `storage_assets.pending_events` like `identity_accounts`.
- `platform_contracts/registry.py`: `storage.asset_ready` v1, `ids_only`, producer `platform_storage`, the same five
  keys, no consumer yet.
- `platform_flags/registry.py`: `platform.storage_uploads` (audience `test`, default off), registry version 10. Preview
  environment rule set on by operator `E1` (audited); production has no rule, so it is off.
- `docs/contracts/direct_access_allowlist.json`: `platform_events->storage_assets` (relay, ops status, restriction
  settling touch only `pending_events` and `relay_fence`: the outbox, as for identity).
- `docs/contracts/openapi.json` and `docs/contracts/events.json`: snapshots rewritten (insertions only).
- `tests/harness/added_routes.py`: the two routes, `in_schema=True`.

## Tests
- New `tests/test_t16_p1_uploads.py` (13 tests; the real-provider sample is opt-in with `T16_REAL_STORAGE=1`).
- Expectations updated for the approved additions: migration discovery prefixes and count (21 -> 23), flags registry
  version (9 -> 10), the preview-on flag set, the event report (a `platform_storage` type with no consumer),
  `tests/worker_db.py` (the storage module's motor client is a small app client), and the e1 routes-digest checks:
  the served digest is the new one, and the table minus the two storage routes still hashes to the T9-C1..T15-C1
  digest.
