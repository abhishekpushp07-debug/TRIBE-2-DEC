# T18-R2: an inline tabs banner, and the perf profile (D-67)

## 1. The tabs banner is an inline safe-area slot
- **`DeletionFrame`** (`mobile/src/features/account/banner.tsx`) wraps the `<Tabs>` in `app/(tabs)/_layout.tsx`.
  It follows the T12 `DeprecationFrame` pattern:
  - While a deletion is pending, a strip at the top (`tabs-deletion-slot`) pads the top inset itself and holds the
    banner with its Cancel button.
  - Everything below gets a top inset of 0, so the title bar and content start under the strip and are never
    covered.
  - The overlay (`position: absolute`) is gone.
- **One stable tree:** the frame and the inset provider are always rendered, so the tabs never remount when the
  strip appears or goes away.
- **Stacking:** `DeprecationFrame` wraps the whole stack and gives its children top 0. So under a deprecation
  notice, the deletion strip sits directly below the notice, then the title bar.
- **Profile:** the inline `DeletionBanner` there is unchanged.
- **Test:** a new case in `mobile/src/features/account/__tests__/logic.test.mjs` checks four things:
  - the tabs layout uses `DeletionFrame` and has no absolute overlay;
  - the slot pads `insets.top`;
  - the children's provider has `top: pending ? 0 : insets.top`;
  - the tree is stable, and the deprecation frame is outside it, so the two stack.
- **Screenshots** (Expo web preview, 390×844):
  - `1-inline-slot.jpg`: the slot is at y 0–93 and the title bar at y 93–146, so there is no overlap.
  - `2-stacked-under-deprecation.jpg`: the deprecation notice is at 0–45, the slot at 45–138 and the title bar at
    138–191, stacked with no overlap.
  
  For screenshot 2, Playwright added a `Deprecation` header to the real deletion status response, which is how a
  deprecated build is told. 0 DELETE requests were sent in either session.
- **Demo account:** the same synthetic `fresh_email` account as in P3c, still pending. **2 sink codes** were
  used, one per sign-in. The page's own code request was answered by a fake.

## 2. The perf profile (D-67)
- **Marker `perf`:** registered in the root `conftest.py`. `pytest_collection_modifyitems` deselects `perf` tests
  unless the mark expression asks for them, so the default command collects 925 of 929 tests. Moved, with their
  Musts unchanged and still `load_isolated`:
  - `tests/test_t14_p2_dlq.py::test_jrn20_q3_q8_poison_entity_does_not_hold_up_2000_healthy_events` (T14 P2
    JRN-20 Q-3);
  - `tests/test_t15_p5_projection.py::test_q3_notice_lag_must_holds_beside_the_projection_consumer` (T15 P5 Q-3);
  - `e1_tests/test_tscheck_t14_jrn20_poison_isolation.py::test_poison_entity_does_not_block_healthy_surge` (the
    same JRN-20 surge, e1);
  - `tests/test_t14_p1_replay.py::test_q5_q8_jrn17_replay_of_10000_keeps_sign_in_p95_and_live_lag` (a
    10,000-event replay beside live traffic, the same kind).
- **The smaller measurements stay in the default suite:** the 200-event Q-9 and the T15 P1 and P4 lag checks.
- **The release cut:** `modules/platform_release/perf.py` `gate()` runs `pytest -q -p no:cacheprovider -m perf`
  three times.
  - Before each pass, the machine must be calm: the 1-minute load per CPU must be at most 0.25, and no other pytest
    session may be running (a pass would exit 4, which counts as not green).
  - Any busy machine, failed pass or interrupted pass raises `Refused`.
  - `candidate.main` calls the gate before building the manifest and refuses the cut with exit 2 without writing
    anything. On success, the manifest records `perf`.
- **Tests** (`modules/platform_release/tests/test_candidate.py`):
  - 3 green passes are required;
  - a failed pass 2 is refused;
  - a busy machine is refused;
  - another session (exit 4) is refused;
  - the cut refuses and writes no manifest when the gate refuses, and records `perf` when it passes;
  - exactly 4 tests carry `perf`, and the conftest deselects them.
- **Docs:** `backend/TESTING.md` has a new section, "The perf profile".

## A test-isolation leak, found and fixed
The first default-suite run after the move had 4 failures:
- `test_t15_p5_projection::test_flag_gates_the_subscription...`
- `test_t15_p4_lineage::test_jrn42...`
- `e1 test_tscheck_t13_jrn5_crash_after_send`
- `e1 test_tscheck_t13_jrn8_ops_cli`

**Cause:**
- `relay.OPTIONAL_ON`, the relay's optional `security_state` subscription, is process-global. An in-process
  worker test adds to it while the projection flag is on.
- Once the perf tests left the default suite, a different set of tests shared each xdist worker. A later test then
  inherited the subscription (`todo: ["security_state"]`) and the projection writes that came with it.
- All 4 failing tests passed on their own.

**Fix (test-only):** an autouse fixture in the root `conftest.py` clears `relay.OPTIONAL_ON` before and after
every test. The 4 tests and their modules then passed (20 passed), and the second full run was clean.

## Checks
- **New tests:** `modules/platform_release/tests/test_candidate.py`, 9 passed (3 of them new).
- **Default suite:** `python -m pytest -q -p no:cacheprovider` from `backend/`, with nobody writing under
  `backend/`:
  - **`926 passed, 6 skipped, 323 warnings in 872.14s`**, exit 0;
  - the 4 `perf` tests deselected;
  - the count includes root's independent tester files in `e1_tests/` (untracked, not committed here).
- **Perf profile:** `python -m modules.platform_release.perf` gave **3/3 green**, on a calm machine.
  - Load per CPU before each pass: 0.008, 0.076 and 0.069 (the limit is 0.25).
  - Each pass: `4 passed`, in 91.7–92.8 s.
  - Full result: `perf-gate.json`.
- **Gates:** contract check `ok` with `[]`, events gate `[]`, policy gate `[]`.
- **Harness `--profile read-only`:** exit 0, hygiene clean.
- **Preview:** every kind unpaused, including `erasure`; `scopes` is `{}`; the storage breaker is `closed` and not
  forced.
- **Mobile:** tests 63/63, `tsc` clean, `eslint` 0 errors.
