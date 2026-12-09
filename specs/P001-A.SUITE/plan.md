# P001-A.SUITE · Plan

No tables, endpoints or screens. Not crucial (harness only).

| File | Change |
|---|---|
| `scripts/suite.mjs` | New reporter (R1, R2). |
| `scripts/test/known-red.json` | New: the failures owned by unfinished units. |
| `scripts/test/suite.test.mjs` | New: R1, R2 against throwaway test folders. |
| `scripts/mobile-lint.mjs`, `scripts/test/mobile-lint.test.mjs` | R3: the session rule follows keys; planted case. |
| `legacy/tribe-21-final.json`, `scripts/test/mobile-switch.test.mjs` | R4: the recorded legacy commit. |
| `scripts/ui-runner.mjs`, `scripts/test/ui.test.mjs` | R5: the installed chromium when Playwright's build is missing. |
| `Makefile` | R6: `scans` creates `.run/`. |
| `scripts/test/p007-issuer.test.mjs` | R7: `mobile/.env` read inside the preview test. |
| `evidence/P001-A.SUITE/`, `evidence/redlogs/P001-A.SUITE.r*` | Runs before and after; red logs. |
