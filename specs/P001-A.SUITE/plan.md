# P001-A.SUITE · Plan

No tables, endpoints or screens. Not crucial (harness only).

| File | Change |
|---|---|
| `scripts/suite.mjs` | New reporter (R1, R2); judges node's events, expected names and messages, the exit code and unique paths (F1 to F3, F5, G2 to G4); sets its exit code so a pipe gets all its output (V1). |
| `scripts/suite-events.mjs` | New: the test reporter that writes node's events as JSON lines (F1). |
| `scripts/test/test-names.json` | New: each file's expected test names (F2). |
| `package.json` | F6: `test:harness` (run by `make test`) is `node scripts/suite.mjs`. |
| `scripts/test/known-red.json` | New: the failures owned by unfinished units, each with its expected message (F3). |
| `scripts/test/suite.test.mjs` | New: R1, R2, F1 to F3, F5, F6, G2 to G4 against throwaway test folders. |
| `scripts/mobile-lint.mjs`, `scripts/test/mobile-lint.test.mjs` | R3, F4, G1, SN1 to SN5, V2 to V4: the session rule follows keys across files and re-exports, read by the TypeScript parser or line by line, over every source and .json file; planted cases. |
| `legacy/tribe-21-final.json`, `scripts/test/mobile-switch.test.mjs` | R4: the recorded legacy commit; F3: the expo-crypto check as its own test. |
| `scripts/ui-runner.mjs`, `scripts/test/ui.test.mjs` | R5: the installed chromium when Playwright's build is missing; F5: its default folder. |
| `Makefile` | R6: `scans` creates `.run/`. |
| `scripts/test/p007-issuer.test.mjs` | R7: `mobile/.env` read inside the preview test. |
| `evidence/P001-A.SUITE/`, `evidence/redlogs/P001-A.SUITE.r*` | Runs before and after; red logs. |
| `specs/P001-A.SUITE/defects/suite.json`, `specs/P001-A.SUITE/defects/lint.json` | Version 3: the defect lists of the reporter and the lint, run by `scripts/mutate.mjs` (evidence in `evidence/P001-A.SUITE.mut-suite/`, `evidence/P001-A.SUITE.mut-lint/`). |
