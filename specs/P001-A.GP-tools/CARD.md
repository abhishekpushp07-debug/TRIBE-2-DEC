# W0-tools · God's Plan tools (pocket P001-A.GP)
**Does:** six tools that let the head run God's Plan by code instead of by reading. They count the spend, build lean agent packs, keep the map, index and preview true, and prove tests by planting defects. The gate refuses false or stale cards and stale or survived mutation evidence.
**Files and interface:**
- `scripts/budget.py`: `log`, `target`, `caps`, `forecast`, `share` (R1-R8); ledger `plan/cost-ledger.csv`.
- `scripts/cost-report.py`: `--json` rows of date, unit, model, job, tokens and dollars.
- `scripts/pack.mjs`: `pack.mjs <job.json> <out.md>`, refused over 25,000 tokens (R9, R10).
- `scripts/summaries.mjs`: `map`, `index`, `check`, `stale`, `preview` (R11-R15). It writes `plan/MAP.md`, `plan/decisions-index.md` and `PREVIEW.md`.
- `scripts/gate.mjs` and `gate.config.json`: R16, fail-closed when summaries fails.
- `scripts/mutate.mjs <defects.json>`: R17. It writes evidence/ID/mutations.json, and restores the file on a timeout or signal.
- `scripts/redlog.mjs`: `judge()` refuses a setup error; it masks machine paths in its log.
**Tests:**
- `scripts/test/budget.test.mjs`, `scripts/test/pack.test.mjs` and `scripts/test/summaries.test.mjs`.
- `scripts/test/gate.test.mjs` and `scripts/test/mutate.test.mjs`.
- Red logs P001-A.GP.r2 to .r8.
**Mutation evidence:** 51 planted defects, all caught. 27 survivors on the first runs were killed by new tests (Rule 63).
- `evidence/P001-A.GP.mut-budget/mutations.json`
- `evidence/P001-A.GP.mut-pack/mutations.json`
- `evidence/P001-A.GP.mut-summaries/mutations.json`
- `evidence/P001-A.GP.mut-gate/mutations.json`
**Decisions:** D-204 and D-205. The spec rulings of 10 Dec are in `specs/P001-A.GP-tools/spec.md`.
**Trials (Rule 33):** Sonnet built GP2, GP3 and GP4. All three were correct but missed boundary tests (5, 8 and 6 survivors). Sonnet hands therefore get mutation runs on every pocket. The head built GP5 and GP6, and its tests missed 8 of 15 as well. Mutation also found one real bug: judge() never matched ERR_MODULE_NOT_FOUND. It was fixed test-first (r8).
**Open:** the Opus review (Rules 68-70); the register entries for planted.mjs (kept, R18) and for the trial results; the cached-pack measurement (Rule 42).
**Cost:** see `plan/cost-ledger.csv`, unit W0-tools.
