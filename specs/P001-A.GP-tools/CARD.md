# W0-tools · God's Plan tools (pocket P001-A.GP)
**Does:** six tools that let the head run God's Plan by code instead of by reading. They count the spend, build lean agent packs, keep the map, index and preview true, and prove tests by planting defects. The gate refuses false or stale cards, a leftover mutation lock, and mutation evidence that is stale, inconsistent with its list or shows a survivor.
**Files and interface:**
- `scripts/budget.py`: `log`, `target`, `caps`, `forecast`, `share` (R1-R8); ledger `plan/cost-ledger.csv`.
- `scripts/cost-report.py`: `--json` rows of date, unit, model, job, tokens and dollars.
- `scripts/pack.mjs`: `pack.mjs <job.json> <out.md>`, refused over 25,000 tokens (R9, R10).
- `scripts/summaries.mjs`: `map`, `index`, `check`, `stale`, `preview` (R11-R15). It writes `plan/MAP.md`, `plan/decisions-index.md` and `PREVIEW.md`.
- `scripts/gate.mjs` and `gate.config.json`: R16, R20, R21; fail-closed when summaries fails; names lists never run.
- `scripts/mutate.mjs <defects.json>`: R17, R19-R21. It refuses a bad list or a red baseline, locks .mutate-backup with a manifest, and writes evidence/ID/mutations.json bound to the list, the command and the test files. `--restore` puts back a file an interrupted run left planted.
- `scripts/redlog.mjs`: `judge()` counts an assertion only at a line's start or in TAP form, and refuses a setup error (R22); it masks machine paths in its log.
**Tests:**
- `scripts/test/budget.test.mjs`, `scripts/test/pack.test.mjs` and `scripts/test/summaries.test.mjs`.
- `scripts/test/gate.test.mjs` and `scripts/test/mutate.test.mjs`; outputs in `evidence/P001-A.GP/gate-tests.txt`.
- Red logs P001-A.GP.r2 to .r15 (r9 to r15: the fixes after the review of 10 Dec). All 30 committed red logs pass the R22 judge.
**Mutation evidence:**
- `evidence/P001-A.GP.mut-gate/mutations.json`: 66 planted defects on gate.mjs, redlog.mjs and mutate.mjs, all caught, on the R21 runner.
- `evidence/P001-A.GP.mut-budget/mutations.json`, `evidence/P001-A.GP.mut-pack/mutations.json` and `evidence/P001-A.GP.mut-summaries/mutations.json` predate R21 and fail the gate until another fixer reruns them on its own branch.
**Decisions:** D-204 and D-205. The spec rulings of 10 Dec, and R19-R22 (fixes after the review), are in `specs/P001-A.GP-tools/spec.md`.
**Trials (Rule 33):** Sonnet built GP2, GP3 and GP4. All three were correct but missed boundary tests (5, 8 and 6 survivors). Sonnet hands therefore get mutation runs on every pocket. The head built GP5 and GP6, and its tests missed 8 of 15 as well. Mutation also found one real bug: judge() never matched ERR_MODULE_NOT_FOUND. It was fixed test-first (r8).
**Review of 10 Dec (slice C), fixed test-first:** no baseline (C-1), pipe-close hang (C-2), evidence not bound (C-3, A2-4), no lock and silent start-up restore (C-4, C-6, A2-8), unchecked id (C-5), SIGHUP and SIGQUIT (A2-7), judge matching anywhere (A2-9, A3-3), bad lists (R2-7, R3-7), weak tests (R2-8, A3-9, R3-9), absolute node path in the gate list (R3-8).
**Open:** the budget, pack and summaries lists still name an absolute node and their evidence predates R21 (another fixer, separate branch). The register entries for planted.mjs (kept, R18) and the trial results; the cached-pack measurement (Rule 42).
**Cost:** see `plan/cost-ledger.csv`, unit W0-tools.
