# Tribe 6 P6 · Close-out (CS-204, REQ-8/REQ-16/REQ-17) [observed 2026-12-03 UTC]

- **Tool:** `python -m modules.platform_release.closeout --id ID --target URL --label preview|production`. It records `docs/evidence/release/<ID>/closeout-<label>-<UTC>.json` and exits 0 for Released, 1 for Pending.
- **Final candidate:** `T6-C2` at `cf00970`, the P6 code commit. Its manifest and contract are in `docs/evidence/release/T6-C2/`.
- **Compatibility:** the T6-C2 backend against T6-C1's contract gave **pass** (`p6-compat-C2-vs-C1.json`).
- **Preview close-out (JRN-9 first half):** **Released**. Preview served `{"commit":"cf00970","manifest_id":"T6-C2",…}`.
- **Drift drill (Q-3, JRN-9 second half):** `p6-drift-drill.json`.
  - **Control:** the real manifest gave **Released**.
  - **Planted cases, detected 3/3:**
    - **Wrong commit:** the manifest names 9c18c71, which gave `Pending: drift: serving commit cf00970 changes code since 9c18c71: […]`.
    - **Changed lockfile:** gave `Pending: drift: lockfile mobile/yarn.lock changed`.
    - **Undeclared route:** gave `Pending: drift: undeclared route /api/v1/release`.
- **Unit tests:** `modules/platform_release/tests/test_closeout.py`, using a fake target over `httpx.MockTransport`.
  - Released when everything matches.
  - Every reason: unknown commit, foreign commit, older commit, registry, undeclared route, missing route, negative check, manifest ID, release endpoint unavailable, lockfile.
  - Document-only descendants are accepted; code descendants are drift.
- **Production:** prepared, NOT run. See `docs/evidence/release/T6-C2/production-closeout.md`.

## After testing iteration 9 [observed]
- **Fixes:** commit `e4308f5`.
  - `freeze check` uses the freeze as first committed.
  - Close-out compares the hash of the declarations file (hidden routes) at the serving commit, and lists `unverified` items.
  - `canary open` refuses keys that have no measured route.
  - The contract check lists empty arrays as unverified, not failed.
  - The candidate command refuses untracked code.
- **Final candidate: `T6-C3` at `e4308f5`.**
  - **Compatibility:** C3 against C2's contract gave **pass**; unverified: `status_list[]`, which is an empty array on preview.
  - **Preview close-out:** **Released**.
  - **Drift drill:** control Released, **4/4** detected. The three Q-3 cases plus a changed hidden-route declarations file.
- **Production:** the prepared close-out is now `../../release/T6-C3/production-closeout.md`. T6-C2's copy is marked superseded.
