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
  - step 8 (P001-A): pocket `P001-A.A` (platform facts) rebuilt test-first as version 2 after its first review failed; its second review is running.
  - `P001-A.PROG` (the progress script) version 2: reads node's TAP output too (Node 22 prints TAP when piped), a TAP warning counts, simplify pass, 12 tests; review next.
  - `P001-A.I` (Android build path): every toolchain version checked at its source (check 6), links in D-161 and D-162; review next.
- **Phase:** P001-A (Build), pocket A.

## The exact next pocket
1. Finish `P001-A.A`: the independent review of version 2, then `python3 scripts/progress.py mark P001-A.A done`.
   - Then the same for `P001-A.PROG` and `P001-A.I` (independent review, then `mark … done`).
   - Record test evidence with an explicit `--test-reporter=spec`: Node 22 prints TAP when its output is not a terminal.
   - Found by its first review, for pocket `P001-A.C`: `scripts/cpu-quota.mjs` (the first build's quota labeller) reads only cgroup v2 files and exits 1 on this cgroup v1 container.
2. `P001-A.B`: map the repository (active engine, legacy, Emergent glue) and baseline every layer of the inherited suite.
3. `P001-A.S4`: move `backend/`, `frontend/`, `mobile/`, `test_reports/` to `legacy/emergent-v1/` with complete before and after runs.

## Blockers
- B-001: real-device benchmarks need phones and a USB connection (OA-02, OA-03). Nothing else waits on it.

## Owner actions waiting
- OA-01 visibility, OA-02 phones, OA-03 USB connection, OA-04 package name. See `OWNER-ACTIONS.md`.

## Files to know
- Rules: `CLAUDE.md`. Decisions: `plan/02-decision-register.md` (from D-154). Conflicts: `plan/conflicts.md`.
- Maps of everything read: `plan/maps/`. Notes: `NOTES.md`.
- Benchmarks: `benchmarks/metrics.md`, `gaps.md`, `devices.md`.
