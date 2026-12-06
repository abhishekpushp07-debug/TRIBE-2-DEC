# Tribe 16 P1 (CS-175): narrow upload authority: results

Requirements REQ-62 to REQ-69; journeys JRN-52 to JRN-55; Q-1, Q-2, Q-4, Q-6. Measurements: `measure.json`
(written by `tests/test_t16_p1_uploads.py`). Live preview check: `live_preview.json`. What changed: `freeze.md`.

## Routes (flag `platform.storage_uploads`: on in preview by an audited environment rule, off in production)
- `POST /api/v1/storage/uploads` `{purpose, content_type, size}` -> `201 {upload_id, upload_grant, expires_at, size,
  content_type}`. Refusals: `400 purpose_unknown`, `415 type_not_allowed`, `413 too_large`, `429 quota_exceeded`
  (20 per user per day for `avatar`), `422 validation_failed`, `401` signed out.
- `PUT /api/v1/storage/uploads/{upload_id}` with `X-Upload-Grant` and the declared `Content-Type` ->
  `200 {upload_id, status: "ready", rev, size, sha256}`. Refusals: `403 grant_invalid` (unknown, someone else's, or
  another upload's grant), `403 grant_expired`, `409 grant_used` (replay, a second concurrent use, a use after
  finalize), `400 size_mismatch`, `415 type_mismatch` (header or magic bytes), `413 body_too_large` (over the 5 MiB
  upload budget), `503 storage_unavailable` + `Retry-After` (every store try failed, or no master key).
- Both are signed-in only, use Tribe 11 idempotency with actor scope (a retried `PUT` with the same key replays and
  stores nothing new), and answer Tribe 12 problems. Flag off: the canonical 404 on both.
- Served: `/api/openapi.json` lists both (`live_preview.json`). The contract snapshot was rewritten with insertions only.
- `routes_digest` is `sha256:6728402a31b8c0628b0e5b3fe03ce24bdc33df5f108151e54552e70066a8df4d`. The table minus
  `POST /api/v1/storage/uploads` and `PUT /api/v1/storage/uploads/{upload_id}` hashes to
  `sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed`, the T9-C1..T15-C1 digest. That is the
  e1 check `test_routes_digest_changes_only_by_storage_routes`.

## Crypto-shredding foundation (REQ-63, Q-4)
- AES-256-GCM per object with a fresh 256-bit data key and nonce, bound to the asset id and revision; the data key is
  wrapped by the storage master key under AES-256-GCM, bound to asset, revision and kid. `storage_assets.pinned`
  holds `wrapped_key`, `nonce` and `kid`. The provider receives `application/octet-stream` ciphertext only
  (plaintext length + the 16-byte tag, no header).
- Master key: generated server-side in this container (`crypto generate --kid preview-1`) into the gitignored
  `backend/storage_master.preview.env`, mode 0600, read only when the backend is positively preview (REQ-27 rule).
  Production: `STORAGE_MASTER_KEY`/`STORAGE_MASTER_KID` through the secrets card, with an offline backup first:
  `docs/storage/key-management.md` and `docs/ops/deploy-checklist.md`.
- No key: `503 storage_unavailable` and nothing stored (`test_no_master_key_refuses_and_stores_nothing`); production
  and unknown environments never read the preview file (`test_master_key_loads_only_in_preview`).

## Measured
| Item | Result | Must | Meter |
|---|---|---|---|
| Q-1 grant replay | **0** successful writes in 200 attempts: 80 replays after finalize (409), 40 expired (403), 30 someone else's grant (403), 25 concurrent second uses (409; each race had exactly one 200) and 25 replays of those (409). The pinned revision stayed rev 1 with its single path; 26 provider puts for 26 granted uploads | 0 | 200 attempts |
| Q-2 type spoof | **0** accepted of 50 fixtures (15 non-image shapes, truncated or near-miss magic, and the other real image types, each declared as each allowed type): all `415 type_mismatch`; nothing pinned or stored; the grant stays usable | 0 | 50 |
| Q-4 at rest | **0** of 100 stored objects readable as plaintext (fake store: ciphertext differs, no plaintext window, no image magic, decrypts exactly); 100 distinct wrapped keys. Real provider: 3 of 3 objects read back raw from Emergent are ciphertext and decrypt to the upload | 0 | 100 (+3 real) |
| Q-6 reserve + upload + pin, 2 MB | our path p50 **8.7 ms**, p95 **10.0 ms**, 30 runs, fake store. Adding the provider's own 5 MB put p95 from P0 (609 ms; 2 MB is smaller) bounds it at about **620 ms**. Real end to end at 64 KB (reserve + send + pin through Emergent): 267, 105, 89 ms | 3000 (Plan 1500) | 30 runs |
| JRN-55 slow uploads vs sign-in | 8 uploads of 2 MB dribbled over about 8 s each (past the T11 5 s body deadline) filled the upload pool (`upload` 8, `priority` 0, `protected` 0). A 9th was shed `503 overloaded` at once. 100 sign-in calls (email request + verify) ran entirely while all 8 were in flight: p95 1.96 ms before, 2.29 ms during, **+0.34 ms**. All 8 uploads then pinned (200) | +20 ms | 100 + 100 calls |

## Journeys
- **JRN-52:** a 2 MB JPEG is reserved, sent and pinned: `ready`, rev 1, sha256 and size; one object at
  `tribe/test/a/<asset_id>/1-<16 hex>` (tests use the `tribe/test/` prefix, D-56; production is `tribe/a/`), stored as
  ciphertext; `storage.asset_ready` appended in the pin write and moved by the T13 relay into `events_outbox`
  (`source: storage_assets`, IDs only, `todo: []`). No path appears in any response. Only the grant's sha256 is
  stored, and it ends `used`. Audit: `reserved`, `pinned`.
- **JRN-53:** replay after finalize and an expired grant are refused; the pinned revision is unchanged (Q-1).
- **JRN-54:** type not allowed (415), over the cap (413), unknown purpose (400), size 0 (422), header type mismatch
  (415), short and long bodies (400 `size_mismatch`), body over the upload budget (413), missing grant (422), wrong
  grant (403): nothing pinned; afterwards the right bytes still go through with the same grant.
- **JRN-55:** see above.
- **Retries (REQ-62/66):** two injected ConnectTimeouts, then success: 3 attempts, 3 distinct paths recorded in Mongo
  before each put, the third pinned. Every try failing: `503 storage_unavailable` with `Retry-After: 2`, the grant
  goes back to `issued`, and a later send with the same grant pins it. No path was ever written twice.
- **Live preview** (`live_preview.json`, no provider write): both routes in `/api/openapi.json`; signed out 401;
  reserve 201; PNG bytes declared JPEG 415 `type_mismatch`; wrong grant 403; a 5 MiB + 1 body 413 `body_too_large`.

## Event and gates (REQ-69)
- `storage.asset_ready` v1 in the T15 registry: `ids_only`, producer `platform_storage`, the five ID keys, 90-day
  retention, no consumer yet. `docs/contracts/events.json` rewritten (insertions only).
- The relay reads `storage_assets` (`relay.SOURCES`); the direct-access allowlist gains
  `platform_events->storage_assets` for `relay.py`, `ops.py` and `restrictions.py`. This is needed because the
  scanner follows the `SOURCES` loop, and the access is only to the outbox fields.
- `python -m modules.platform_api.contract check`: `"findings": []`. `python -m modules.platform_contracts.gate`:
  `"findings": []`. Harness `--profile read-only`: exit 0
  (`docs/evidence/tribe/runs/run_20261204t220808z_5d436f.json`).

## Storage writes (D-56)
- Real provider: 3 objects of 64 KB under `tribe/test/a/`, written once by the opt-in
  `test_real_provider_sample` (`T16_REAL_STORAGE=1`); the paths are in `measure.json` -> `real_provider`. Every other
  test uses the fake store, so the full suite writes nothing to the provider.

## Q-3 (no key anywhere) and hygiene
- A fixed-string search for the master key value and the platform key value over `backend/` (excluding `*.env`),
  `docs/`, `memory/`, `tests/`, the suite log and the measurement files: 0 files each.
- Grants are stored only as sha256 (checked in JRN-52). Wrapped keys and nonces are never written to evidence.
- Hygiene: `clean: files_scanned=453 binary_skipped=200 hits=0`.

## Not in P1
- Reads (P2), the abandoned-upload sweeper (P3), cost (P4), the circuit breaker and storage-loss mode (P5), and
  lifecycle and holds (P6). The preview reservation made by the live check stays `reserved` for P3 to reconcile.
