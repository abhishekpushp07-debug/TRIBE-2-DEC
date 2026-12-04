# Tribe 16 P2 (CS-176): protected read access: results

Requirements REQ-70 to REQ-72; journeys JRN-56 and JRN-57; Q-3, Q-7. Measurements: `measure.json`. Live preview:
`live_preview.json`. What changed: `freeze.md`. The flow and residual limits: `docs/storage/access.md`.

## Routes (flag `platform.storage_reads`: on in preview by an audited environment rule, off in production)
- `POST /api/v1/storage/assets/{asset_id}/read-grant` returns `201 {read_grant, expires_at, max_uses: 3,
  content_type, size}`. It is `protected` and Tribe 11 idempotent.
- `GET /api/v1/storage/media/{asset_id}` with `X-Read-Grant` returns `200`: the decrypted bytes, with
  `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, the stored type and
  `Content-Disposition: inline; filename="avatar-<asset_id>.<ext>"`. It has its own `media` pool.
- `POST /api/v1/storage/assets/{asset_id}/revoke` (the owner) returns `200 {asset_id, status: "revoked"}` and is
  idempotent. The system path is `reads.revoke(d, id, "system")`.
- Everything not visible to the caller answers the canonical 404, identical to an unknown route
  (`live_preview.json`: missing asset, missing grant, wrong grant, missing asset revoke, and an unknown route
  side by side). Signed out: `401`.
- **Grant in a header, not the path:** the backend's access log records request paths, so a grant in the path
  would be logged.
- `/api/openapi.json` serves all five storage routes. `routes_digest`:
  `sha256:89f56c9ca8e2ba92e0cfcaec170c14e5a421ca7e8839db7cf33123e14b560ac4`. The table minus the five storage
  routes hashes to `sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed` (T9-C1..T15-C1). P1
  alone was `sha256:6728402a…`; P2 adds exactly the three routes above. The contract snapshot changed by insertions
  only.

## Access rules (REQ-70)
- **Audience hook:** `purposes.AUDIENCE[purpose](db, actor, asset)`, read live at every grant and every use. Avatar is
  `owner_only`; Tribe 17 widens it there.
- **Readable:** `ready`, not `revoked`, no `hold` (the field P6 sets), and no T14 restriction watermark on the owner
  or on the asset covering the pin time.
- **The grant:** 60 s, at most 3 uses, bound to the asset, its pinned revision and the actor, stored as sha256 only.

## Measured
| Item | Result | Must | Meter |
|---|---|---|---|
| Q-3 revocation | 100 grants, each used once (mid-life), then 50 revoked by owner revoke and 50 by a restriction watermark on the owner. 100 next uses gave 100 canonical 404s and **0 bytes served**. New grants: 404. Separately, 10 revokes or restrictions injected between the fetch and the send gave 10 refusals with nothing sent | 0 | 100 |
| Q-7 grant + first byte, 2 MB | our path p50 **6.8 ms**, p95 **7.4 ms**, 30 runs, fake store. Adding P0's provider 5 MB get p95 (398 ms; 2 MB is smaller) bounds it at about **405 ms**. Real raw gets of P1's 64 KB test objects: 216 ms (including `/init`), then 104 ms | 800 (Plan 400) | 30 runs + 2 real reads |
| Media surge vs text | with a 1.5 s store, 16 reads filled the media pool (`media` 16, `protected` 0, `priority` 0); a 17th was shed `503 overloaded`; 60 `/auth/me` calls during the surge: p95 1.53 ms before, 1.79 ms during (**+0.27 ms**); all 16 reads then 200 | n/a | 16 + 60 |

## Journeys
- **JRN-56:** the owner gets a grant and the exact original bytes back (PNG), with `private, no-store`, `nosniff`,
  `image/png` and the generated inline filename. No path appears in any header or body. Another user is refused at the
  grant, and refused again with the owner's grant; both are the same 404 as a missing asset. Uses: 3, then 404.
  An expired grant gets 404; a not-ready asset gets 404; signed out gets 401.
- **JRN-57:** revoke while grants are outstanding: each is refused at its next use, and new grants are refused (Q-3).
- **Integrity:** one flipped bit in the stored GCM tag gives `503 storage_unavailable`; no bytes are released and
  `read_refused`/`integrity` is audited. Decryption verifies before it returns; the whole object (at most 5 MiB) is
  buffered, by design at this size.

## Storage use (D-56)
- No new real object was written in P2. The only real provider calls are 2 raw reads of P1's 64 KB `tribe/test/a`
  objects (opt-in `test_real_provider_two_reads`, `T16_REAL_STORAGE=1`); everything else uses the fake store.

## Gates and hygiene
- `python -m modules.platform_api.contract check`: `"findings": []`. `python -m modules.platform_contracts.gate`:
  `"findings": []`. Direct access: `[]` (the restriction check goes through `platform_events.restrictions.covers`).
- Harness `--profile read-only`: exit 0 (`docs/evidence/tribe/runs/run_20261204t222746z_1614fb.json`).
- Q-3 (no key anywhere): a fixed-string search for the master key and platform key values over `backend/`
  (excluding `*.env`), `docs/`, `memory/`, `tests/`, the suite log and the measurements: 0 files each. Read grants are
  stored only as sha256.
- Hygiene: `clean: files_scanned=459 binary_skipped=200 hits=0`.
- `ops status`: `paused` all false, `scopes` `{}`.
