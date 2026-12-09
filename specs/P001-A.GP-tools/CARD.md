# W0-tools · God's Plan tools (pocket P001-A.GP)
**Does:** six tools that let the head run God's Plan by code instead of by reading. They count the spend, build lean agent packs, keep the map, index and preview true, and prove tests by planting defects. The gate refuses false or stale cards, a leftover mutation lock, and mutation evidence that is stale, inconsistent with its list or shows a survivor.
**Files and interface:**
- `scripts/budget.py`: `log`, `target`, `caps`, `forecast`, `share` (R1-R8, R23, R24, R26); ledger `plan/cost-ledger.csv`. `log` holds the lock plan/.cost-ledger.lock and refuses a window that overlaps one logged for the same folder; `forecast` leaves done units without ledger rows out of the ratio and adds what is left of W0-tools' $410.
- `scripts/cost-report.py`: `--json` rows of date, unit, model, job, tokens and dollars. Prices keyed by exact id, one per current model; a unit outside the unit list is unassigned; a bare date is midnight IST (R25, R26).
- `scripts/pack.mjs`: `pack.mjs <job.json> <out.md>`, refused over 25,000 tokens (R9, R10); a validated job, and a diff restricted to paths without user git settings (R31).
- `scripts/summaries.mjs`: `map`, `index`, `check`, `stale`, `preview` (R11-R15, R27-R31). It writes `plan/MAP.md`, `plan/decisions-index.md` and `PREVIEW.md`, from the repository root; cards are read outside code fences, and stale by ancestry.
- `scripts/gate.mjs` and `gate.config.json`: R16, R20, R21; fail-closed when summaries fails; names lists never run.
- `scripts/mutate.mjs <defects.json>`: R17, R19-R21. It refuses a bad list or a red baseline, locks .mutate-backup with a manifest, and writes evidence/ID/mutations.json bound to the list, the command and the test files. `--restore` puts back a file an interrupted run left planted.
- `scripts/redlog.mjs`: `judge()` counts an assertion only at a line's start or in TAP form, and refuses a setup error (R22); it masks machine paths in its log.
**Tests:**
- `scripts/test/budget.test.mjs`, `scripts/test/cost-report.test.mjs`, `scripts/test/pack.test.mjs` and `scripts/test/summaries.test.mjs`; outputs in `evidence/P001-A.GP/budget-tests.txt`, `evidence/P001-A.GP/pack-tests.txt` and `evidence/P001-A.GP/summaries-tests.txt`.
- `scripts/test/gate.test.mjs` and `scripts/test/mutate.test.mjs`; outputs in `evidence/P001-A.GP/gate-tests.txt`.
- Red logs P001-A.GP.r2 to .r24 and .p1 to .p3 (r9 to r24 and p1 to p3: the fixes after the review of 10 Dec). Every committed red log passes the R22 judge.
**Mutation evidence:**
- `evidence/P001-A.GP.mut-gate/mutations.json`: 66 planted defects on gate.mjs, redlog.mjs and mutate.mjs, all caught, on the R21 runner.
- `evidence/P001-A.GP.mut-budget/mutations.json`: 52 planted on budget.py and cost-report.py (12 first, 10 by the O1 reviewers, 30 on the fixes), all caught, on the R21 runner.
- `evidence/P001-A.GP.mut-summaries/mutations.json`: 43 planted on summaries.mjs (11 first, 8 by the O2 reviewers, 24 on the fixes), all caught.
- `evidence/P001-A.GP.mut-pack/mutations.json`: 45 planted on pack.mjs (12 first, 33 on the fixes and the reviewers' cases), all caught, on the R21 runner.
**Decisions:** D-204 and D-205. The spec rulings of 10 Dec, and R19-R31 (fixes after the review), are in `specs/P001-A.GP-tools/spec.md`.
**Trials (Rule 33):** Sonnet built GP2, GP3 and GP4. All three were correct but missed boundary tests (5, 8 and 6 survivors). Sonnet hands therefore get mutation runs on every pocket. The head built GP5 and GP6, and its tests missed 8 of 15 as well. Mutation also found one real bug: judge() never matched ERR_MODULE_NOT_FOUND. It was fixed test-first (r8).
**Review of 10 Dec (slice C), fixed test-first:** no baseline (C-1), pipe-close hang (C-2), evidence not bound (C-3, A2-4), no lock and silent start-up restore (C-4, C-6, A2-8), unchecked id (C-5), SIGHUP and SIGQUIT (A2-7), judge matching anywhere (A2-9, A3-3), bad lists (R2-7, R3-7), weak tests (R2-8, A3-9, R3-9), absolute node path in the gate list (R3-8).
**Review of 10 Dec (slices O1 and O2), fixed test-first:** forecast ratio and W0-tools (O1-1, B2-1, B2-2), log lock and per-folder windows (B2-3, B2-7, O1-3), exact prices and known units (B2-4, B2-6), IST dates and the first tag (B2-5, B2-8, O1-2), fences, root and ids (P2-1, P2-11), stale by ancestry (P2-2), index choices (P2-3), committed previews (O2-2, P2-7), commands by Object.hasOwn (P2-10), killing tests (B2-9, P2-5, P2-6).
**Open:** three reviewers on slice C's fix diff (Rule 70); one check of the O1 and O2 fixes. The register entries for planted.mjs (kept, R18) and the trial results; the cached-pack measurement (Rule 42).
**Cost:** see `plan/cost-ledger.csv`, unit W0-tools.
