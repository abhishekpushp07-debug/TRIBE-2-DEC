# HANDOFF (read this first in every new session)

The next session starts by checking the real repository against this note (CLAUDE.md section 9).

## Where things stand (8 Dec 2026, session 1)
- **Model:** Claude Opus 5.5 (`claude-opus-5-5`, read from the session record).
- **Repository:** `tribe-2-dec`, branch `tribe`, **public** by the owner's choice (OA-01).
- **Section 10 of CLAUDE.md:**
  - step 1 (branch), 2 (model), 3 (visibility): done;
  - step 4 (move the old Emergent folders to `legacy/emergent-v1/`): pending as pocket `P001-A.S4`, after the inherited suite baseline (D-160);
  - step 5 (read): replaced by the owner's "read everything deeply" (D-156); reader agents write maps to `plan/maps/`;
  - step 6 (create the plan files): done;
  - step 8 (P001-A): four pockets built, none done yet. Each independent review is in `reports/P001-A.md` and on the task list:
    - `P001-A.A` (platform facts): version 3, rebuilt test-first after the second review failed (49 findings), is merged (4f70533; 21 of 21 tests, 79 of 79 planted defects caught). Its third independent review is next.
    - `P001-A.I` (Android build path) version 2 is merged (00d38d1): the installer pins and checks the Android CLI too, installs build-tools 36.0.0 (what AGP 9.5.3 uses) and keeps everything in the SDK folder; 19 unit tests on fixture SDKs (no network), 55 of 55 planted defects caught; cold and warm build times, dependency verification on. Its second independent review is next.
    - `P001-A.PROG` (progress script): review of version 2 failed (the re-check reads only the exit code; coded node warnings, skips and comment-only test names slip through). Version 3 on local branch `rework-PROG3`.
    - `P001-A.B` (repository map and baseline): built, 43 of 43 planted defects caught; independent review running.
  - The three rework branches live in git worktrees under the session scratch folder and are NOT pushed (only `tribe` is pushed). If this session ends before they merge, redo them from the review findings in the task list.
- **Phase:** P001-A (Build), pocket A.

## The exact next pocket
1. `P001-A.A`: its third independent review; then `python3 scripts/progress.py mark P001-A.A done`. `P001-A.I`: its second independent review; then mark it done. Merge `rework-PROG3` into `tribe` after reading its diff; record each `tests.txt` at a clean commit with `scripts/progress.py record`; a fresh independent review of each; then `python3 scripts/progress.py mark <id> done`.
   - Record test evidence with an explicit `--test-reporter=spec`: Node 22 prints TAP when its output is not a terminal.
   - For pocket `P001-A.C`: `scripts/cpu-quota.mjs` (the first build's quota labeller) reads only cgroup v2 files and exits 1 on this cgroup v1 container.
2. `P001-A.B`: act on its review, then mark it done.
3. The deep-read maps: conflict candidates are being checked against their sources for `plan/conflicts.md` (from C-007), with `plan/maps/README.md` as the index; then commit `plan/maps/`.
4. `P001-A.S4`: move `backend/`, `frontend/`, `mobile/`, `test_reports/` to `legacy/emergent-v1/` with complete before and after runs (`scripts/verify-steps.mjs`).

## Blockers
- B-001: real-device benchmarks need phones and a USB connection (OA-02, OA-03). Nothing else waits on it.

## Owner actions waiting
- OA-01 visibility, OA-02 phones, OA-03 USB connection, OA-04 package name. See `OWNER-ACTIONS.md`.

## Files to know
- Rules: `CLAUDE.md`. Decisions: `plan/02-decision-register.md` (from D-154). Conflicts: `plan/conflicts.md`.
- Maps of everything read: `plan/maps/`. Notes: `NOTES.md`.
- Benchmarks: `benchmarks/metrics.md`, `gaps.md`, `devices.md`.
