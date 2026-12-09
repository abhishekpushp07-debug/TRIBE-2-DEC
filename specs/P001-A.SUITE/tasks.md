# P001-A.SUITE · Tasks

- [x] T1 Save the base run (`npm ci`, no build, 7 failing items): `evidence/P001-A.SUITE/suite-before.txt`.
- [x] T2 Write `scripts/test/suite.test.mjs` (R1, R2); red log `P001-A.SUITE.r1` covers `scripts/suite.mjs`.
- [x] T3 Add the planted session case to `scripts/test/mobile-lint.test.mjs` (R3); red log `r2` covers `scripts/mobile-lint.mjs`.
- [x] T4 Make `scripts/test/mobile-switch.test.mjs` read the recorded commit (R4); red log `r3` covers `legacy/tribe-21-final.json`.
- [x] T5 Add the fallback case to `scripts/test/ui.test.mjs` (R5); red log `r4` covers `scripts/ui-runner.mjs`.
- [x] T6 Run `scripts/test/planted.test.mjs` with the build and no `.run/` (R6); red log `r5` covers `Makefile` (`evidence/P001-A.SUITE/scans-before.txt`).
- [x] T7 Write `scripts/suite.mjs`, fix `scripts/mobile-lint.mjs`, write `legacy/tribe-21-final.json`, fix `scripts/ui-runner.mjs` and `Makefile`; each test green.
- [x] T8 Read `mobile/.env` inside the preview test in `scripts/test/p007-issuer.test.mjs` (R7).
- [x] T9 Two parts of `scripts/suite.mjs` had no test of their own (the build step; the guard for a failure it cannot read by name): each was taken out, its test written and run red (`r6`, `r7`), and the code put back.
- [x] T10 Write `scripts/test/known-red.json` (two P007-A02 items); `node scripts/suite.mjs` exits 0; save `evidence/P001-A.SUITE/suite.txt` with paths masked.
