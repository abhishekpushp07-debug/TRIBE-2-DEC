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

## After the review of 10 Dec
- [x] T11 F1: write the F1 tests (red log `r8`, covers `scripts/suite.mjs`, `scripts/suite-events.mjs`); write `scripts/suite-events.mjs` and judge from its events.
- [x] T12 F2: write the F2 tests (`r9`, covers `scripts/suite.mjs`, `scripts/test/test-names.json`); add `--write-names` and write `scripts/test/test-names.json`.
- [x] T13 F3: write the F3 tests (`r10`, covers `scripts/suite.mjs`; recorded again because the first recording also covered `known-red.json`, which existed before it); split the mobile-switch D test; add `expect` to each entry.
- [x] T14 F4: write the across-files lint test (`r11`, covers `scripts/mobile-lint.mjs`); collect keys from every code file.
- [x] T15 F6: write the `make test` test (`r12`, covers `package.json`); `test:harness` runs `node scripts/suite.mjs`.
- [x] T16 F5: plant each defect, write its test and run it red (`r13` first failure only, `r14` no exit clause, `r15` another default browser folder), then put the code back.
- [x] T17 `node scripts/suite.mjs` exits 0 here and in a fresh clone; save `evidence/P001-A.SUITE/suite.txt` and `suite-clone.txt`. Note `scripts/rollback-legacy.sh` for P001-A.S4.

## After the fix check of c556aa8..f9bf2d0
- [x] T18 G1: write the two G1 lint tests (`r16`, covers `scripts/mobile-lint.mjs`); parse with typescript, else read line by line.
- [x] T19 G2, G3: write the G2 test (`r17`) and the G3 test (`r18`), both covering `scripts/suite.mjs`; fix the exit rule and make paths unique; retitle F2 and F3.
- [x] T20 G4: write the vanished-file and signal tests, each red against a planted defect (`r19`, `r20`), then put the code back.
- [x] T21 Rewrite `scripts/test/test-names.json`; `node scripts/suite.mjs` exits 0 here and in a fresh clone; refresh `suite.txt` and `suite-clone.txt`.

## After the second fix check (SN1 to SN6)
- [x] T22 SN1 to SN4: write `E/G/O SN1 to SN4 both readers agree …` (`r21`, covers `scripts/mobile-lint.mjs`); read `ns["NAME"]`, follow re-exports, drop comments, join wrapped statements, accept `as const`.
- [x] T23 SN5: write `E/G/O SN5 …` (`r22`); read every source file and .json under the app.
- [x] T24 Plant the two defects the second fix check left alive (line reader without multi-line aliases, `r23`; re-exports not followed, `r24`), see the SN1 to SN4 test fail, put the code back.
- [x] T25 SN6: the lint's limits written into the spec (no code). Rewrite `test-names.json`; refresh `suite.txt` and `suite-clone.txt`.
