# Tribe 16 P2 (CS-176): freeze: what changed

Scope: REQ-70 to REQ-72, JRN-56 and JRN-57. No UI; mobile and web untouched; identity unchanged.

## `backend/modules/platform_storage/`
- New `reads.py`:
  - `issue`: read grant, 60 s, 3 uses, bound to asset + revision + actor, sha256 only.
  - `read`: use compare-and-set, live check, fetch, AES-GCM verify + sha256, last live check, private headers.
  - `revoke`: owner or system.
  - `readable`: ready, not revoked or held, no T14 watermark on the owner or the asset.
- `purposes.py`: `AUDIENCE` (the per-purpose audience hook; avatar = `owner_only`) and `EXTENSIONS`.
- `routes.py`: `POST /assets/{asset_id}/read-grant`, `POST /assets/{asset_id}/revoke`, `GET /media/{asset_id}`.
  - All behind `platform.storage_reads`, signed in, Tribe 11 idempotency on both POSTs, Tribe 12 problems.
  - Refusals are the canonical 404 (`problem_404`).
- `provider.py`: the fake store's `latency` now applies to reads too (the surge test).

## Outside the module
- `platform_api/budgets.py`: the `media` class: 16 per process, 30 s, no body. `/api/v1/storage/media` is `media`;
  `/api/v1/storage/assets` is `protected`.
- `platform_flags/registry.py`: `platform.storage_reads` (audience `test`, default off), registry version 11. Preview
  environment rule set on by operator `E1` (audited); production has none, so it is off.
- `tests/harness/added_routes.py`: the three routes, `in_schema=True`.
- `docs/contracts/openapi.json`: snapshot rewritten (211 insertions, no deletions). `events.json` unchanged: P2 emits
  no event.
- `docs/storage/access.md`: the flow, grant rules and residual limits.

## Tests
- New `tests/test_t16_p2_reads.py`: 8 tests. The 2 real raw reads are opt-in with `T16_REAL_STORAGE=1`.
- Updated for the approved additions:
  - flags registry version 10 -> 11;
  - the preview-on flag set;
  - e1 digest: the served digest is the new one, and the table minus the five storage routes still hashes to the
    T9-C1..T15-C1 digest.
