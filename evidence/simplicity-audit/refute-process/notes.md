plan/maps citations in this file refer to the tree at bab9f46; D-178 removed the maps later.
# Skeptic notes: process abstractions (refute-process)

Read-only. Repo /home/user/tribe-2-dec @ 502ef28 (branch tribe). Worktrees read-only.

## Measured so far
- Ledger: 3,730 rows (3,330 A + 400 B). Every guide feature = 26 rows, ids PNNN-A.<n><A..Z> (e.g. P050-A.1A..1Z = C13). Unit id = strip last letter.
- P001-A.B commits 8e306a0 d93ed33 e1ead94: 37 unique files, +3,515 -5 (B-numstat.txt). Process files ~15 files / ~749 lines; deliverable 207 lines (map 91 + script 116); tests 297.
- spec.md of P001-A.B names 4 R4 tests (verify-steps) + 3 map tests. Check 3 needs only >=1 named test -> the map test was NOT forced by check 3; it came from section 4 (requirements R1-R3 -> failing tests first).
- Guide P020 1B "Build or adopt" includes "A test double stands in for any paid provider" (code). 1Y Converge: "Run the full project suite ... no warnings" (a run). 1Z: "Switch-off and rollback rehearsal", "Founder-check script ... run by the tester" (runs). 1X Speed and lightness: EXPLAIN ANALYZE, p95 (measurement, no natural test).
- spec-kit SKILL.md:36 Mode B "produce constitution.md, spec.md, plan.md, tasks.md"; :31 lean preset. Upstream presets/lean/README.md (downloaded dl-speckit/lean-README.md): lean = specify->spec.md, plan->plan.md, tasks->tasks.md, "Each command produces a single focused Markdown file" = ONE FILE PER COMMAND, still three files.
- No .specify/ constitution in repo (CLAUDE.md acts as constitution).
- Node 22.23.5 and 24.22.3 junit reporter: assertion failure, ReferenceError in body, and import error at load ALL give <failure type="testCodeFailure">; only the body text has "AssertionError [ERR_ASSERTION]". (junit/a,b,c.test.mjs)
- Gradle 8.14.3 (offline, cached junit 4.13.2): one XML per class (TEST-ATest.xml, TEST-BTest.xml); NPE is <failure type="java.lang.NullPointerException"> (errors="0"); assertion is type="java.lang.AssertionError". Second unchanged run: ":test UP-TO-DATE", "BUILD SUCCESSFUL", XML timestamp unchanged (stale) -> both text (PASS_MARK ^BUILD SUCCESSFUL) and XML can show an old run.
- progress.py HEAD 584 lines; wt-PROG3 v3 progress.py 1,030 lines, test 1,182 lines (growth continues).
- git archive HEAD -- 'evidence/*/tests.txt' 'specs/*/spec.md' | tar -x: 10 ms here; synthetic 3,700 pockets (7,400 files): 0.37 s. 200 x git show: 0.44 s (~2.2 ms each).
- .gitignore has dist, *pyc*, *.pem, *.env, **/*.zip etc. -> files under evidence/ can be ignored; `git status --porcelain` does not list ignored files.
- Suite-before logs at 75c1b25 in wt-I2, wt-PROG3, wt-A3: different md5 (timings) but same summary 83/76/7 and 239 lines each. Baseline is NOT green (7 fail) while D8 text says green before and after.
- GitHub Actions retention (docs.github.com managing-github-actions-settings): default 90 days; public repos 1-90 days; private 1-400. Repo is public (CLAUDE.md:479).
- OWNER-ACTIONS.md table already has "Needed by" column (P006-B for OA-02/OA-03) and each item "If no answer" -> BLOCKERS.md B-001 duplicates it; PROGRESS.md "Atka hua" already cites OA-02, OA-03, not B-001.
- D-156 has options (a)/(b) and records the METHOD (reader agents -> plan/maps/) -> not a pure restatement of C-001.
- D-155 (decided) fixes specs/<pocket>-<slug>/ and reports "one section per pocket, under 15 lines" -> proposals on spec unit / reports supersede a decided entry.
- plan/maps: 30 files, 6.2 MB, 18,054 lines, 0 tracked (untracked), no README yet.
- Redlog entries across worktrees: 15 unique, 13 with hand suffixes (.r2-.r6, .r2-int).
- gate.config.json production includes apps/android/ and scripts/ -> anything moved into apps/android needs red-log coverage.
- wt-I2 spec: real app shell is P006 (out of scope), spike package dev.tribe.spike, final name is OA-04.

## More measurements
- Feature rows: 2,886 (111 features x 26). 1,482 of them (57 single-feature phases) have letter-only ids (P007-A.A = "A02: Read and restate"), same shape as 390 of 444 standalone ids -> unit key must come from the title's feature code.
- Ledger 6 cols 186,229 bytes -> 4 cols 156,374 (saves 29,855, 16%); phase == id prefix for all rows.
- 561 doc-title rows; 111 "Speed and lightness" rows (measurement, no natural test).
- Growth per rework: platform-facts 174->278->496 (test 77->425->890); verify-steps 116->236 (test 196->626); android-sdk.sh 54->66 (test 54->363); progress.py 584->1,030 (test 324->1,182). Map test 100->189 (wt-B2 v2 reads frozen commit dc64176).
- D-MAP cited in wt-S4 spec.md:36,:53; recorded in no register (HEAD, wt-S4, wt-B2: 0 hits).
- Lightness list (plan/repo-map.md:63-80, 12 rows) names P001-A.V "Wiring ADR", P002-A.Q "Preview wiring per the P001 ADR", P006-A.1B "Fresh Expo app": their ledger titles carry no retirement.
- make numbers lints memory/product/try/P0*/report.md only (Makefile:33-34). numbers-lint on reports/P001-A.md: numbers_ok false, 4 problems; reports use "(measured" x24, "[measured]" x0.
- Inherited P005 process scripts (strikes 13, evidence-pack 30, planted 61, founder-check 42, briefing-check 10, rehearsal-report 8, context-overhead 27, doubles 16, numbers-lint 7, suite-check 19 = 233 lines; tests 214). strikes.mjs:4 default path /app/memory/product/try/... Only own tests and test_reports reference most of them.
- Review findings: 1,298 lines in scratch only (review-*-findings.txt); no review file tracked.
- Guide per-feature artifacts: restatement.md x111, "approval file" x112, "Founder-check script" x112, STATUS.md 112 mentions in 85 files; none mapped in conflicts/register/CLAUDE.md.
- lizard 1.26.1 MIT, uploaded 2026-11-16, languages include Kotlin, TypeScript, JavaScript, Python (not bash).
- Node 24 junit writes absolute file= paths (3 in d.test.mjs); Node 22 none.
- GitHub docs: Actions logs/artifacts default 90 days; public repo max 90; private max 400.
- D-163 per-phase re-base (V-39: "so earlier phases are never gated after the fact", memory/product/try/VISIT-LIST.md:57).

## Verdict summary
1 spec unit: stands-with-changes (D-155 superseded; title-keyed unit; carve-out + contracts/migrations; guide-size spec)
2 kind union: stands-with-changes (derive code from diff; run kind needs raw output; prove != typed row)
3 JUnit XML: stands-with-changes (node failure type useless; Gradle per-class files; UP-TO-DATE stale; suite-level skip check)
4 progress.py: stands-with-changes (git archive instead of worktree+status; v3 is 1,030 lines)
5 one spec file: stands-with-changes (lean preset = 3 files; SKILL.md:36)
6 review: stands-with-changes (typed findings; carve-out; diff cap; commit findings)
7 mutate: stands-with-changes (reviewer plants; assertion judge)
8 suite logs: stands-with-changes (CI retention 90 d public; green wording; all layers)
9 redlog numbering: stands
10 simplify: stands-with-changes (lizard, no new size.mjs)
11 version-N: stands (push, never squash)
12 tools in evidence: stands-with-changes (spike tree deleted, not apps/android; one-off tools deleted)
13 reports: stands-with-changes (5-line vs 26 pockets; numbers-lint on reports/)
14 HANDOFF/NOTES: stands
15 BLOCKERS: stands-with-changes (Needed by column exists)
16 repo-map: stands-with-changes (keep lightness list in a D entry; check-3 claim wrong)
17 section 10: stands (treat as public)
18-25 keeps: stand; owner preview: stands-with-changes (goldens per pocket break D8)
