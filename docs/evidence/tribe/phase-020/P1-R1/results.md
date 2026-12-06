# T20 P1-R1 — `retain` holds for case evidence (D-87)

Labels: **measured**, **inferred**, **guessed**.

## 1. T16 hold kind `retain` (shared contract)
- **Reason:** a `case_evidence` hold must keep an avatar from disposition and crypto-shred for the appeal window +
  30 days without hiding it from those normal policy lets read it. A T16 hold stopped every read (P1 deviation 1).
- **Change:** `disposition.hold(..., kind="legal"|"retain", hold_id=None)`; with `hold_id` it is an idempotent upsert
  (no second audit row). New public `disposition.retain(d, asset_id, operator, reason, until, hold_id)`.
  `held()` / new `read_holds()` (reads) count every kind but `retain`; `holds_for()` (disposition, erasure,
  reconcile, crypto-shred) counts every kind. Unknown kinds are refused when placing and read as `legal`.
- **Impact:** `reads.readable` (via `held`): retain holds no longer stop reads; legal holds unchanged.
  Disposition, `erase_owner`, the reconcile pass: unchanged (every kind blocks). The ops command line places legal
  holds only (unchanged). The audit row gains `hold_kind`. Safety (`actions._evidence_hold`, `_restricted`). Docs:
  `docs/storage/lifecycle.md`.
- **Fail safe — measured** (`tests/test_t20_p1r1_retain.py`): the T19-C1 build (`git archive 152d85c`, its own
  `reads`, `disposition` and `reconcile`) on a retain-held asset: `readable` False, `held` True, the reconcile pass
  `blocked_by_hold` 1, the key material kept. The current build with an unknown kind (`future`): owner read 404 and
  disposition blocked, as legal.
- **Behaviour — measured:** retain: owner read 201, disposition blocked, erasure blocked; legal: owner read 404,
  disposition blocked; placing kind `bogus` raises.

## 2. `case_evidence` on `retain`; P1 workarounds reverted — measured
- The owner reads their own photo while hidden (201).
- `unhide_profile` no longer releases evidence holds (the hold is still active after a restore, and the photo reads).
- `_restricted` (the unhide check) asks `disposition.held` (legal holds), with no safety exception.
- The T19 hide-then-unhide race test (`test_t19_p3a2_actions.py`, Q-8) passes unchanged (not edited in P1-R1).
- `clear_fields`: snapshot, no hold (unchanged).

## 3. Deterministic hold ID — measured
`hold_ev_<decision_id>`, placed by `disposition.retain` (upsert). A crash between placing and recording (the
decision's `hold_id` removed, then the step run twice more): **1 hold, 1 `hold_placed` audit row**, the ID
recorded on the decision.

## 4. Snapshot by asset ID — measured
`test_a_ready_asset_never_changes_bytes_or_revision`: a second send on a ready asset's upload (other bytes) is
refused; `state` ready, `rev` 1, `pinned` (hash, size, key material) and `attempts` byte-equal before and after.

## 5. Leftover assets of deleted synthetic test accounts — measured
- Synthetic: the owner account is gone and has no `identity_deletions` record. The test helpers hard-delete
  tscheck accounts; a real deletion goes through T18 erasure, which keeps that record and disposes the assets
  (inferred from the code). Matched owners 267 of 267 orphan owners.
- Before: 786 orphan asset records = 756 `abandoned` (no key material, no object), 15 `revoked` and 15 `ready`
  with key material.
- Disposed through `disposition.erase_owner` (crypto-shred, reason `erasure`): **30 assets of 15 owners, 0 held**;
  15 `storage_audit` rows `synthetic_cleanup` (owner ID, counts, operator, reason). After: 756 `abandoned`,
  30 `disposed`, **0 with key material**.
- Not touched: the 756 `abandoned` records hold nothing to shred, and T16 has no public function that deletes a
  record; 15 orphan profile records (not assets) were left (deviation; inferred harmless).
- From now on: `e1_tests/devhelp.delete_account(s)` (the shared cleanup) removes the account's safety
  `case_evidence` retain holds and runs `disposition.erase_owner` before deleting a tscheck account;
  `t19_world.cleanup` still removes its decisions' holds first.

## 6. Suite, regression list, gates
- **Regression list (storage and holds) — measured:** 30 files, 109 passed, 2 skipped, before the suite:
  `test_t16_p1_uploads`, `test_t16_p2_reads`, `test_t16_p3_reconcile`, `test_t16_p4_usage`, `test_t16_p5_breaker`,
  `test_t16_p6_lifecycle`, `test_t18_p3b1_erasure`, `test_t18_p3b3_dominance`, `test_t19_p3a1_staff`,
  `test_t19_p3a2_actions`, `test_t19_p3ar1_crash`, `test_t19_p3ar2_vocab`, `test_t19_p3ar3_revoke`,
  `test_t20_h2_recover`, `test_t20_p1_evidence`, `test_t20_p1r1_retain`, and the live e1 checks
  `t16_jrn52`–`t16_jrn64` (11 files), `t18_jrn88_90_erasure`, `t19_jrn104_105_hide`, `t19_jrn106_108_actions`.
- **Suite — measured:** **981 passed, 6 skipped** (one run).
- **Gates — measured:** contract `[]` (N-1 `T19-C1`; no route change), events `True []`, policy `[]`; harness exit 0,
  hygiene clean (592 files).
- **Preview after — measured:** workers unpaused, scopes `{}`, 0 open DLQ, breaker closed (auto), staff `[]`, safety
  collections 0, `case_evidence` holds 0, orphan assets with key material 0 (also after the suite's live tests,
  which now go through the new cleanup).
