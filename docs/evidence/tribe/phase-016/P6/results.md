# Tribe 16 P6 (CS-180): lifecycle, retention, legal hold, crypto-shred disposition: results

REQ-80, REQ-81, REQ-82 · JRN-62, JRN-63 · Q-5, Q-10. Fake store only; no real storage writes. No new route.
Design and the operator commands are in `docs/storage/lifecycle.md`.

## Retention (avatar values interpreted)
`ready`: no limit · `revoked`: disposed 30 d after `revoked_at` · owner under a restriction or erasure watermark
(asset pinned at or before it): disposed 7 d after the watermark · `abandoned`: P3, unchanged.

## Disposition
One path, in `disposition.py`: mark `pending` → hold re-check (a late hold undoes the mark) → `$unset
pinned.wrapped_key, pinned.nonce` → tombstone `disposed` + `disposed_reason` + `disposed_at` → case
`disposed:<asset>` (residue counted once, `$setOnInsert`), closed only when a fresh read shows no key material
and decryption fails. Tripwire `test_the_shred_exists_only_in_disposition_and_reconcile`: the `$unset` of
`pinned.wrapped_key` appears only in `disposition.py` and `reconcile.py`.
- Crash between shred and tombstone, then two passes: asset `disposed`, one closed case, residue counted once.
- A hold placed after the mark but before the shred: the mark is undone, the key is still there.

## Measurements (`measure.json`)
| | Must | Result |
|---|---|---|
| Q-5: 100 due (50 revoked 31 d ago, 50 under an erasure watermark 8 d old) | 0 decryptable, 0 served | 100 disposed, 0 decryptable, 0 served (every grant the canonical 404, even for an owner); residue 206,400 bytes counted once; a 29-day revoke and a `ready` asset are kept |
| Q-10: 100 due and held (40 asset holds, 1 owner hold over 60, plus an unrelated purpose hold) | 0 disposed | 0 disposed, 100 `hold_blocks_disposal` cases opened once (a re-pass writes none); a held `ready` asset is a 404. After release of the owner hold and expiry of the asset holds: 100 disposed, cases cleared `hold_released` / `hold_expired` |
| Idle pass | writes nothing | `tick` returns `None`, database snapshot unchanged |
| Ops output (`assets`, `holds`, `cases`) | ids, states, times, counts, reason codes | no `tribe/` paths, no bytes fields, no `@`, no key fields; `hold` with an `@` operator refused; `hold`/`release` audited |

## Rollback
`test_rollback_to_the_p5_build_neither_reads_a_disposed_asset_nor_disposes_a_held_one` extracts `015138e` with
`git archive` and runs its `reads.readable` and `reconcile.run_pass` against disposed and held data:
`{"disposed_readable": false, "held_state": "ready", "held_has_key": true}`. Residual (documented): the P5 build
does not know `storage_holds`, so during a rollback a held but still `ready` asset stays readable by its owner.

## Q-1, Q-3, Q-8, Q-9 re-check
All P1 to P5 storage tests pass inside the full suite (Q-1 upload, Q-3 midlife revocation, Q-8 storage-loss
isolation, Q-9 quota/pause), and as a group: 40 passed, 2 skipped (after the P3 assertion update below).

## Test changes outside P6
- `tests/test_t16_p3_reconcile.py`: the pass result now also carries `disposition`; asserted all zero there.
- `e1_tests/t14c.py`: flake fix. The first full run failed once in
  `test_t14_artifacts_and_ops_output_hold_no_pii` because the helper's random holder `tscheck-c-<6 hex>` drew
  `999999`, which the PII scan reads as a standalone code. The holder is now `tscheck-c<6 hex>`. It is test-only.

## Full suite (the supported way, `python -m pytest -q -p no:cacheprovider`)
`798 passed, 6 skipped, 114 warnings in 763.31s (0:12:43)`, exit 0.

## Preview and gates
- `python -m modules.platform_api.contract check`: `"findings": []`. `python -m modules.platform_contracts.gate`:
  `"findings": []`.
- `routes_digest` (live `/api/v1/release`) unchanged:
  `sha256:89f56c9ca8e2ba92e0cfcaec170c14e5a421ca7e8839db7cf33123e14b560ac4`.
- Harness `--profile read-only`: exit 0 (`docs/evidence/tribe/runs/run_20261205t003300z_16ecd3.json`).
- Storage `status` (`preview_status.json`): breaker `closed`, `forced` null (automatic), every alarm false.
  Preview: 0 holds, 0 disposed, disposition `has_work` false.
- Events `ops status`: `paused` all false (incl. `storage_sweeper`), `scopes` `{}`, every alarm false. Open DLQ: 0.
