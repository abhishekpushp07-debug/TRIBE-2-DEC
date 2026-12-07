# Handover: T21 P4c (stopped by owner, not committed)

Stopped at a safe point. The full backend suite had finished and was green. P4c is **not committed** because the live JRN-135 recheck and the `hi-dark-05` retake were not run.

## Commits made

- `feac6e9`: docs only, D-109 register
- `2b9a167`: docs only, D-110 register

## Final test lines, after the last change on each surface (verbatim)

- **Backend:** full suite, run after the last backend change (the D-110 vocab-pin line) and a backend restart:
  `1046 passed, 7 skipped, 664 warnings in 1406.96s (0:23:26)` (exit 0)
- **Mobile:** `node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"`, run after the last mobile change:
  `ℹ tests 109` / `ℹ pass 109` / `ℹ fail 0`
- **`tsc --noEmit`:** exit 0. **eslint** on `mobile/src/features/safety/**`: no issues.
- **`python -m modules.platform_api.contract check`:** findings `[]`

## Uncommitted P4c files (all intended for the one P4c commit)

- `backend/modules/safety/policy.py`: `NOT_REASONS_FOR` and `reasons_for()` (`restrict_account` excludes `no_violation`, `needs_senior_review` and `legal`); additive vocab `action_reasons`
- `backend/modules/safety/actions.py`: `_validate` refuses an excluded reason with `422 reason_not_for_action`
- `backend/modules/safety/staff_routes.py`: `Vocab.action_reasons` (optional)
- `backend/tests/test_t21_p4c_reasons.py` (new): the map, the vocab, the legal path, 422 with nothing written, an allowed reason still works
- `backend/tests/test_t19_p3ar2_vocab.py`: the pinned key set gains `"action_reasons"` (D-110, that line only)
- `docs/contracts/openapi.json`: snapshot adds `action_reasons` (11 lines)
- `docs/evidence/tribe/phase-021/P4/measure.json`: adds `p4c_reasons`
- `mobile/src/contract/api-use.json`: drops the P4b unchecked duplicate of the actions POST; the note names the new fields
- `mobile/src/features/safety/console-logic.ts`: `reasonsFor()`; `keepChoice` uses the per-action list
- `mobile/src/features/safety/case-screen.tsx`: reason chips from `reasonsFor(v, choice.action)`; switching action clears a disallowed reason; after a lifted 200 the row is hidden at once (`rowsShown`/`goneAfter`), then the case reloads
- `mobile/src/features/safety/restriction-logic.ts`: `rowsShown`, `goneAfter`
- `mobile/src/features/safety/__tests__/restrictions.test.mjs`: P4c tests (4 HI strings, per-action chips, instant Lift)
- `mobile/src/features/safety/__tests__/console.test.mjs`: the source check now looks for `reasonsFor(v, choice.action).map`
- `mobile/src/i18n/strings.ts`: HI `safety.restricted.body` is now `"{capability} {date} IST तक बंद है"`

These are not mine; they were present and left untouched:
- modified: `memory/product/HANDOFF.md`, `memory/product/overview.md`, `memory/product/plan/02-decision-register.md`, `memory/product/plan/STATUS.md`
- untracked: `memory/product/plan/tribe/14-central-features.md`, `15-roadmap-v2.md`, `16-mission-phase1-audit.md`

## What remains

1. Live JRN-135 recheck on preview with self-deleting synthetic accounts and audited CLI staff grants. The helper is `/tmp/lean/t21p4ui.py`, with steps `setup`, `lead_case`, `state` and `cleanup`; the lead claims in the UI with `moderation-claim-button`.
   - The restrict reason chips must not include `no_violation`, `needs_senior_review` or `legal`.
   - After Lift returns 200, the row count must be 0 at once.
2. Retake `docs/evidence/tribe/phase-021/P4/hi-dark-05-member-notice.jpg` (HI dark, Edit profile notice, new body). Screenshots land in `/root/.emergent/.screenshots/`; copy them into the P4 evidence folder.
3. Add the recheck results to P4 `measure.json` and `summary.md`, and correct the P4b mobile-test claim (P4b shipped 2 failing mobile tests, fixed here).
4. Check preview is clean, then make one P4c commit of the files above.

## Preview at stop (measured, read-only baseline)

- accounts 2 (real IDs unchanged), test addresses 0, tombstones 26
- staff rows 0, cases 0, restrictions 0, revocations 0, DLQ 0
- no worker paused, breaker closed (no row)
- diff against the post-P3 baseline: none
- Historical `measure.json` files rewritten by the suite are restored.
