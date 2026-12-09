plan/maps citations in this file refer to the tree at bab9f46; D-178 removed the maps later.
# cut-process working notes (simplicity audit, process abstractions) — 2026-12-08

Repo /home/user/tribe-2-dec @ 502ef28 (branch tribe). Worktrees read-only. Scripts: classify.sh, classify2.sh, pocket_cost.py (this folder).

## M1. One finished pocket today (P001-A.B: 8e306a0 d93ed33 e1ead94) — classify.sh
TOTAL 41 file-changes, 3,516 lines added:
  code (scripts/verify-steps.mjs) 116 | deliverable doc plan/repo-map.md 91 (in "records") | tests 297
  spec/plan/tasks 110 | evidence 2,889 (baseline 2,262 + mutation 166 + other 351 + redlog 110) | records (report, handoff, ledger) ~13
  => process artifacts (spec+evidence+records) ~3,000 lines for 207 deliverable lines (14.5x); evidence = 82% of lines.
Other pockets (HEAD): P001-A 12ae820: 2,735 lines (code 228); P001-A.A v1+v2: 4,124 (code 250); P001-A.PROG v1+v2: 6,167 (code 950, ledger 3,730 rows).
Reworks (classify2.sh, 75c1b25..HEAD): A3 2,483 lines (code +410, evidence 1,362); I2 7,247 (code +55, evidence 6,704 = 92.5%); PROG3 2,055 (code 0, tests +1,010, evidence 965); S4 689.
Latest version of each P001-A pocket (pocket_cost.py): code 1,451 | tests 3,297 | spec 721 | evidence 18,227 lines in 139 files.
  P001-A.I: 66-line installer, 7,342+701 evidence lines (131x). P001-A.PROG: 584 code, 1,149 test lines (v3, red).

## M2. Same fact, many homes
"43 of 43 planted defects" appears in tasks.md:10, HANDOFF.md:17, PROGRESS.md:10, reports/P001-A.md:47, mutations.txt:1,3 + commit d93ed33.
Report sections: 8-11 lines but ~2,300 chars each (lines up to 544 chars) — "under 15 lines" met by long lines.

## M3. Per-pocket duplicates of a shared engine
mutations.py: A 237 (v3) / I 155 / PROG 81 / B 116 lines; each re-implements plant/run/restore/count; A parses TAP (`^# pass`), PROG and B parse spec (`^ℹ pass`).
CLAUDE.md never asks for mutations (grep mutation|planted -> no hit). First build already had scripts/planted.mjs (61 lines, different purpose).
suite-before-harness.log recorded 3 times at the same commit 75c1b25 (wt-I2, wt-PROG3, wt-A3; same command, same summary).
suite logs: 2,112 lines in HEAD, all with the same 6 inherited failures; harness layer only (not the full suite D8 names).
version-1/ evidence folders duplicate git history: 1,081 lines (A) in HEAD; +1,017 (I) in wt-I2.

## M4. Ledger
3,730 rows; 2,886 = steps of 111 features' own Spec Kit flow (Read and restate 111, Change plan 111, Contracts first 111,
RED test 111, RED->GREEN test N 888, Converge 117, Evidence and close 111, ...); 400 prove pockets.
Columns phase and evidence are derivable from id; progress.py:141 and :307 validate them (branches that exist only to check derived data).
Lock R12 (v3 spec:40): `git rev-parse --git-path progress.lock` = .git/worktrees/wt-PROG3/progress.lock in a worktree vs .git/progress.lock in main -> does not guard parallel worktrees.
progress.py v2 483 code lines: ledger 98, check2 run 69, update 66, glue 63, cli 52, check3 38, percent 30, check1 12, check4 12, header 43.
Node 22 and 24 --test-reporter=junit verified here (junit/ folder): <skipped type="skipped|todo">, <failure type="testCodeFailure">, nested suites, counts.

## M5. Reviews
review findings files: A 169 lines (10 blockers), A2 248 (3), B 340 (4), I 248 (5), PROG2 293 (8). Every review -> new version, specs and tests grow:
  B test 198 -> 579 lines (wt-B2, uncommitted), PROG test 324 -> 1,149, A test -> 877, platform-facts 250 -> 496.

## M6. Spec Kit upstream
.claude/skills/spec-kit/SKILL.md:31 "Presets: `lean` = minimal prompts and artifacts for small jobs".
gh search code github/spec-kit: presets/lean/README.md "Each command produces a single focused Markdown file with no boilerplate sections";
newsletters 2026-May/June: "ceremony overhead for small tasks" is a top cited concern.

## M7. Spec unit vs ledger row (python over plan/progress.csv)
3,330 build rows = 111 feature units (2,886 step rows, titles "A02: ...") + 444 standalone pockets in 16 phases (P001-P006, P019, P029, ...).
=> spec/review/defect units would be 555 instead of 3,330 (6.0x fewer). Guide itself: one restatement per feature in 5-10 lines (P020.md:72-76),
one change plan (P020.md:80-84), one converge (P020.md:142-145), one evidence pack + one commit (P020.md:146-150).
Rows with no natural test: 561 doc steps (Read and restate, Build or adopt, Change plan, Converge, Evidence and close) + 400 prove = 961 (25.8%).
progress.py verify() (303-323) demands tests.txt + spec-named tests for every done row; no kind branch (PROVE used only at :34, :106).

## M8. Parsers of node's human test output (grep 'ℹ|# tests|not ok')
scripts/evidence-pack.mjs planted.mjs redlog.mjs suite-check.mjs verify-steps.mjs progress.py + mutations.py x5 (A, B, PROG, I in wt-I2, S4 in scratch) = 11.
Node 22 prints TAP when not a terminal (reports/P001-A.md:36) -> PROG v2. JUnit XML verified: node v22.23.5 + v24.22.3 (--test-reporter=junit),
pytest --junitxml (local run); Gradle writes JUnit XML by default (docs.gradle.org/current/userguide/java_testing.html, fetched).
redlog judge() rejects JUnit 5 AssertionFailedError (plan/maps/guide/first-build-audit.md:306).

## M9. Records
No script reads reports/, HANDOFF, NOTES, BLOCKERS, OWNER-ACTIONS, conflicts, register, simplify.txt, mutations.txt or suite logs
(grep over scripts/ and Makefile: only a NOTES.md mention in a progress.py string at :433).
HANDOFF:29-33 = BLOCKERS + OWNER-ACTIONS; HANDOFF:35-38 = CLAUDE.md §10; NOTES.md:10 stale (45 tests vs 83 in B's suite-after).
BLOCKERS.md:7 B-001 needs "OA-02 + OA-03". D-156 (register:31-37) restates C-001.
Report sections 2,132-2,324 chars each, lines up to 544 chars.

## M10. Copies of what git holds / tools in evidence
version-1 folders: A 1,081 lines (10 files, HEAD), I 1,038 (wt-I2). Pre-simplify copies: simplify-before-v2.mjs 278 (wt-A3), android-sdk.pre-simplify.sh 65 (wt-I2).
Scripts in evidence: wt-I2 10 scripts / 677 lines (version-sources.sh 25, sdk-manifest.py 130, catalog-versions.py 78, shmetrics.sh 17, pre-simplify 65, mutations.py 155, maven-probe.sh 8 ...).
Spike tree in evidence (wt-I2): 18 files / 3,839 lines incl. gradlew 251 and verification-metadata.xml 3,155. CLAUDE.md:373 "Keep helper scripts in scripts/".
Red-log entries across branches: 14 (12 with hand-made suffixes .r2-.r6, .r2-int) because redlog.mjs:26 refuses a second log per pocket;
ad-hoc red logs outside the gate: 7 files / 792 lines.

## M11. Review ratchet (versions)
platform-facts.mjs 174 -> 278 -> ~493 (wt-A3, being edited); its test 77 -> 425 -> ~890. android-sdk.sh 54 -> 66; tests 54 -> 406.
progress.py 655 -> 584 (v3 code pending); test 269 -> 324 -> 1,149. verify-steps test 196 -> ~596 (wt-B2, uncommitted).
Review rounds: A v1, A v2, I v1, PROG v2, B v1: all failed (HANDOFF.md:13-17; wt-B2 spec "4 lenses, 50 findings, 2 blockers").

## M12. CLAUDE.md
Process sections chars: §4 1,755, §7 937, §8 850, §9 4,911, §10 1,990 = 10,443 of 35,654 (29%). Line 3 "Use this in one of two ways:" has no two ways (nit).

## Verdict summary (see structured output for details)
simplify: spec unit (feature), doc/prove kind union, progress.py+ledger, test-result format, Spec Kit trio, review, planted defects, red-log ledger,
          suite logs, report, HANDOFF+NOTES, evidence=outputs only, CLAUDE.md §10.
cut: simplify.txt, version-N + pre-simplify copies, BLOCKERS.md, repo-map + its permanent test (after S4).
keep: tests-first gate, OWNER-ACTIONS.md, PROGRESS.md, decision register, conflicts.md, owner restatement for money/sign-in, B-phase gates, owner preview, lean context §7.

## Proposed CLAUDE.md section 4 (replaces CLAUDE.md:282-294; :296-305 stay verbatim)
A spec unit is one guide feature (its lettered steps are its pockets, one ledger row each) or, where a phase has no features, one pocket.
The Spec Kit flow (lean preset), in this order:
1. Restate (once per unit): specs/<unit>/spec.md, about 60 lines at most: what a person can do; numbered requirements; Files (tables,
   one OpenAPI operation per endpoint, screens, exact paths); Tests (one backticked name per line, under the pocket that adds it);
   out of scope; assumptions. Units touching money, sign-in, permissions or deletion: post the restatement for the owner, work elsewhere until seen.
2. Failing test first (every code pocket), recorded with scripts/redlog.mjs.
3. Smallest code that passes; commit at green; record the tests file with scripts/progress.py record.
4. Simplify pass (D15, D16) in the next commit, tests still green: scripts/size.mjs before and after, one report line.
5. Converge (once per unit): compare code with spec; anything missing -> a requirement (and a ledger row if new work), repeat from 2;
   planted defects with scripts/mutate.mjs.
6. Independent review (once per unit, and per pocket touching money, sign-in, permissions or deletion): typed findings
   (breaks R<n> | new requirement with the rule that needs it, else "not needed, D15" | cut); the rework reports net lines.
7. Report (section 9).

## Per-pocket budget (P001-A.B measured vs proposed)
today: 37 files / 3,516 lines in 3 commits; process-only (excl. its baseline deliverable): 12 files / ~740 lines + 2,277-char report section.
proposed per code pocket: red-log entry (2 files), tests.xml (1), one report line; per unit: spec (1), mutations.json + .txt (2), one review;
per commit: evidence/suite/<commit>.log. => ~3 files / ~150 lines per pocket (~4x files, ~5x lines); units 555 vs 3,330 (6.0x).
