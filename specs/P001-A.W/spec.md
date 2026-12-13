# P001-A.W · Delete the spike code

Phase P001-A (Build), pocket W, a doc pocket (D-167), kept by D-195 (register :718-722; `reports/P001-A.md:32`); level L3 (D-226):
the deletion is K2 trial job 1, "edits from exact text" (register :1346; `plan/04-builders-P001-P004.md:44`, :218-224). Guide
source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:81`. Version 1, 13 Dec 2026, measured at 905a0c5. Changes a screen: no

## Restatement

The guide's W deletes the spike code: the throwaway-prototype exception, keeping only the findings and any config or bootstrap
scripts that are proven (P001.md:81). D-170 holds `evidence/` to outputs only and names P001-A.W as the pocket that deletes I's
spike tree (register :251, :255); D-195 adds that F, O and S each delete their own tool in their closing commit, and that "W deletes
I's spike tree and lists every spike path with its last commit" (:722). Row W's proof: "every spike path gone, with its last
commit; suite unchanged by name" (`reports/P001-A.md:32`).
W deletes the 18 files of `evidence/P001-A.I/spike-project/` in one commit made by Sonnet 5.5 from the exact list below, checks
by machine that the changed files equal that list, and has two Opus reviewers read it. It keeps every output, every proven script
and every path that is not spike code. It edits no reference: each one is a record, and its path stays reachable at its last
commit.

**A person can:** see every spike path of P001-A with the commit that brings it back (a reviewer, the head at X); rebuild I's
spike from `git archive 4be918d evidence/P001-A.I/spike-project` (a later Android pocket); trust that the suite lost no test (the
head at Z).

Owner need: none (row W's owner column is "none", `reports/P001-A.md:32`), so no restatement for the owner and no Hinglish.

## What is known (measured at 905a0c5 unless labelled)

1. [measured] I's tree is 18 files, 3,682 text lines and one binary (`wc -l` counts 3,839):
   `git ls-files evidence/P001-A.I/spike-project | wc -l` prints 18;
   `git ls-files -z evidence/P001-A.I/spike-project | xargs -0 cat | wc -l` prints 3839. D-170 counted the same at 673e2a0
   (register :255), and `git diff --stat 673e2a0 HEAD -- evidence/P001-A.I/spike-project` prints nothing. The line count
   includes 157 newline bytes of `gradle-wrapper.jar`, a zip archive (`file`).
2. [measured] Its last commit is 4be918d (`git log -1 --format=%h -- evidence/P001-A.I/spike-project`), "P001-A.I version 2: the
   spike as a buildable tree"; three files last changed in 12ae820. `evidence/P001-A.I/build-times.txt:2-3` names 4be918d as the
   commit of the 18 files.
3. [measured] Nothing the suite, the gate or a check runs reads the tree: `rg -n spike-project scripts tests apps packages db
   mobile gate.config.json package.json Makefile eslint.config.mjs` prints nothing. The harness suite runs
   `scripts/test/*.test.mjs` (`scripts/suite.mjs:28`) and requires the names that ran to equal `scripts/test/test-names.json`
   (:51-58): 19 files, 343 names. The other layers are `node --test` globs under `packages/`, `mobile/`, `apps/` and `db/`
   (`package.json:21-26`). The gate's production paths hold no `evidence/` path (`gate.config.json:4-24`).
   `scripts/summaries.mjs check` reads the paths of the two cards, `specs/P001-A.GP-tools/CARD.md` and
   `specs/P001-A.SUITE/CARD.md` (:112), neither of which names the tree; `stale` skips a path that does not exist (:135).
4. [measured] F and Q already deleted their tools in their closing commits: `evidence/P001-A.F/spike.mjs` in 094fd9e (the tool
   at c2b16e1, `evidence/P001-A.F/spike.txt:1`), `evidence/P001-A.Q/spike.mjs` in ae22dae (the tool at 8197022,
   `evidence/P001-A.Q/spike.txt:1`); `specs/P001-A.F/tasks.md:18`, `specs/P001-A.Q/tasks.md:17`. Each lived only on its rework
   branch, so `git log -1 --format=%h -- <path>` prints nothing on tribe; `git log -1 --full-history --format=%h -- <path>` prints
   the closing commit.
5. [measured] O and S are open (`plan/progress.csv:16`, :20) on branches o-v1 and s-v1. Each plans to delete its tool in its own
   closing commit: `evidence/P001-A.O/probe.mjs` at O's T010 (`git show o-v1:specs/P001-A.O/plan.md`, line 10),
   `evidence/P001-A.S/spike.mjs` at S's T009 (`git show s-v1:specs/P001-A.S/plan.md`, line 9). S's tool reads I's tree from the
   worktree it runs in (`git show s-v1:evidence/P001-A.S/spike.mjs`, line 18; s-v1 is merged and gone, so
   read `git show d8fad35:evidence/P001-A.S/spike.mjs`, line 19, and `specs/P001-A.S/plan.md`, line 35), so a re-run at S's tool commit still finds it.
6. [measured] C, F and I are done (`plan/progress.csv:4`, :7, :10); row W depends on C, F, O and S (`reports/P001-A.md:32`).
7. [documented] The K2 trial: the head gives the exact file list, Sonnet 5.5 applies it, the machine check is `git diff
   --name-only` against the list; two Opus reviewers; a kind goes back to Opus at its first miss (register :1346-1348;
   `plan/04-builders-P001-P004.md:218-224`). If job 1 fails, A.W is redone and every K2 row goes to Opus (:224). Cap: row
   P001-A.W of `plan/05-builders-all.csv` (low $4, high $9, max $11.25).
8. [measured] D-180 cut the app to one app module and one baseline-profile module (register :424), so the tree's four-module
   build files are not the app's config. Its facts are kept as outputs: versions in `evidence/P001-A.I/version-sources.txt`,
   times in `build-times.txt`, sizes in `apk-sizes.txt`, and the decisions in D-161, D-162 and D-217.
9. [measured] The register's counts on the tree re-run from its last commit:
   `git show 4be918d:evidence/P001-A.I/spike-project/gradle/verification-metadata.xml | grep -c '<component '` prints 442 and
   `grep -c '<sha256 '` prints 754, as register :61 says.

## The delete list (T003; every path under `evidence/P001-A.I/spike-project/`)

| # | Path (under the tree) | Files | Lines | Last commit | Why it goes |
|---|---|---|---|---|---|
| 1 | `androidApp/build.gradle.kts` | 1 | 39 | 4be918d | spike build file; D-180 replaced the module layout |
| 2 | `androidApp/src/main/AndroidManifest.xml` | 1 | 13 | 4be918d | spike app source |
| 3 | `androidApp/src/main/kotlin/dev/tribe/spike/MainActivity.kt` | 1 | 40 | 4be918d | spike app source |
| 4 | `androidApp/src/main/res/values/strings.xml` | 1 | 4 | 4be918d | spike app source |
| 5 | `baselineprofile/build.gradle.kts` | 1 | 21 | 4be918d | spike build file |
| 6 | `baselineprofile/src/main/kotlin/dev/tribe/spike/baselineprofile/BaselineProfileGenerator.kt` | 1 | 17 | 4be918d | spike source |
| 7 | `build.gradle.kts` | 1 | 8 | 12ae820 | spike build file |
| 8 | `gradle.properties` | 1 | 5 | 12ae820 | spike config; no live user (fact 3) |
| 9 | `gradle/libs.versions.toml` | 1 | 35 | 4be918d | spike config; versions kept in `version-sources.txt` |
| 10 | `gradle/verification-metadata.xml` | 1 | 3,155 | 4be918d | spike config; its counts re-run from 4be918d (fact 9) |
| 11 | `gradle/wrapper/gradle-wrapper.jar` | 1 | 157 | 4be918d | spike wrapper (binary) |
| 12 | `gradle/wrapper/gradle-wrapper.properties` | 1 | 8 | 4be918d | spike wrapper |
| 13 | `gradlew` | 1 | 251 | 4be918d | spike wrapper script; not a bootstrap script of the app |
| 14 | `macrobenchmark/build.gradle.kts` | 1 | 20 | 4be918d | spike build file; D-180 dropped the module |
| 15 | `macrobenchmark/src/main/kotlin/dev/tribe/spike/macrobenchmark/StartupBenchmark.kt` | 1 | 27 | 4be918d | spike source |
| 16 | `settings.gradle.kts` | 1 | 19 | 12ae820 | spike build file |
| 17 | `shared/build.gradle.kts` | 1 | 14 | 4be918d | spike build file; D-180 dropped `shared/` |
| 18 | `shared/src/commonMain/kotlin/dev/tribe/spike/shared/Greeting.kt` | 1 | 6 | 4be918d | spike source |
| | **Total** | **18** | **3,682** text lines and one binary (`wc -l` 3,839) | 4be918d | P001.md:81; D-170 :255, :265; D-195 :722 |

Rule applied (P001.md:81): a config or bootstrap script stays only if it is proven and has a live user. None of the 18 has one
(facts 3 and 8); each comes back with `git show <last commit>:evidence/P001-A.I/spike-project/<path>`. The Last commit column is what
`git log -1 --format=%h -- <path>` printed before W (it holds at 50bf158^); run after W, it prints the deletion 50bf158, where
the path no longer exists, so the route back reads the column, never a fresh `git log -1`.

**Spike paths that are gone or go with their own pocket** (W checks them at its run and deletes none of them):

| Path | Lines at its tool commit | Tool commit | Deleted in |
|---|---|---|---|
| `evidence/P001-A.F/spike.mjs` | 157 | c2b16e1 | 094fd9e (F's closing commit) |
| `evidence/P001-A.Q/spike.mjs` | 108 | 8197022 | ae22dae (Q's closing commit) |
| `evidence/P001-A.O/probe.mjs` | 467 | 3406694 | 627c02a (O's closing commit) |
| `evidence/P001-A.S/spike.mjs` | 289 | d8fad35 | 42ec65b (S's closing commit) |

## The keep list (each with its proof)

| Path | Last commit | Why it stays | Proof |
|---|---|---|---|
| `scripts/p001/android-sdk.sh` (74 lines) | 8e03dbf | a proven bootstrap script: it installs the Android SDK | D-161 (register :75), D-217; 17 names of `scripts/test/p001-android-sdk.test.mjs` in `test-names.json`; `evidence/P001-A.I/integration-green.log`; `build-times.txt:41` builds on it |
| `scripts/p001/platform-facts.sh` (41 lines) | 3ca4490 | a proven facts script with a test in the suite | P001-A.A version 4d (D-169); 9 names of `scripts/test/p001-platform-facts.test.mjs`; deleting it changes the suite by name (row W) |
| `scripts/legacy-probe.sh` (20 lines) | 1a2735b | probes the old app, not P001-A's spike; another pocket removes it | register :1161 and `plan/repo-map.md:79`: P001-A.S4 removes it with the move |
| `evidence/P001-A.A/maven-probe.txt`, `evidence/P001-A.F/spike.txt`, `evidence/P001-A.LINT/lab/probes.txt`, `evidence/P001-A.Q/spike.txt` (and O's and S's outputs when they merge) | each its own | outputs, the findings | D-170 :262 keeps outputs |
| 10 files under `memory/product/try/` named spike or probe | each its own | the earlier try's records | records; not tools |
| 50 files named probe that are not spike code: `apps/` (2), `db/test-migrations/` (6), `backend/` (17), `tests/` (2), `test_reports/` (3), `docs/evidence/` (19), `docs/decisions/0004-runtime-capability-probes.md` | each its own | production test support, test fixtures, or the old app and its records | not spike code of P001-A [inferred]; the old app's files go with the move (P001-A.S4) |
| `.gitignore:107`, :111 (`/spikes/`) | - | an ignore rule, not a path | keeps spike scratch out of git |

At 905a0c5, `git ls-files | grep -icE 'spike|probe|scripts/p001'` is 85: the 18 deleted and the 67 kept above.

## The references and what happens to each

`rg -n spike-project` over the whole repository (hidden files too) finds 14 files at 905a0c5; no other spike path W deletes is
cited. At 6866a4f it finds 20: the six added are S's merged spec, plan and output (`evidence/P001-A.S/spike.txt:38`, a `cp -a`
of the tree in S's run log) and W's own spec, plan and tasks. The register also names the tree's files without its path:
D-158 :60 (undo: the mirror line in `settings.gradle.kts`, delete `gradle/verification-metadata.xml`) and D-162 :100 and :126
(the spike's `libs.versions.toml` and `gradle-wrapper.properties`; regenerate the metadata). All are records, none a reader.

| Where | What it says | What W does |
|---|---|---|
| `plan/02-decision-register.md:55`, :60, :61, :99, :100, :126 (D-158, its D-217 amendment, D-162) | facts measured on the tree; :99 says it "is kept as a buildable tree" | keeps the text: a record; each count re-runs from 4be918d (fact 9). Open question 1 |
| `plan/02-decision-register.md:251`, :255, :722 | W deletes the tree | keeps; W carries it out |
| `specs/P001-A.I/spec.md:13`, `plan.md:16`, `tasks.md:6`, :25 | I's build of the tree; "pocket W deletes it" | keeps: a done pocket's record |
| `evidence/P001-A.I/build-times.txt:2`, :14, :41; `apk-sizes.txt:5`; `review.md:104`; `review-v2.json` | outputs and the review that name the tree; :41 says "copy evidence/P001-A.I/spike-project" to rebuild | keeps: outputs are not edited; :2-3 name 4be918d, so the rebuild is `git archive 4be918d evidence/P001-A.I/spike-project`. Open question 3 |
| `evidence/paused-2026-12-08/` (4 files), `evidence/paused-2026-12-10/I-v3f-committed.patch`, `evidence/simplicity-audit/cut-product/working-notes.md` | paused work and the audit | keeps: records |
| S, merged: `specs/P001-A.S/spec.md` lines 26-27, `plan.md` line 35, `git show d8fad35:evidence/P001-A.S/spike.mjs` line 19; its output `evidence/P001-A.S/spike.txt:38` | S reads the tree at its tool commit; the output records the copy | keeps: S merges before W runs, and its tool commit still holds the tree |
| tests, the suite, `gate.config.json`, `package.json`, `Makefile`, `CLAUDE.md`, `HANDOFF.md`, `PROGRESS.md`, `reports/`, `docs/`, `scripts/` | none | nothing to change |

References that must change: none.

## Requirements

`<base>` is tribe's tip when T002 runs, after O and S have merged: 9870f24, the second parent of T002's merge d4b860e; `<D>` is
the deletion commit 50bf158.

- **R1** The deletion commit changes exactly the delete list: `diff <(git diff --name-only <D>^ <D> | sort) <(sort list.txt)`
  prints nothing, where `list.txt` is the plan's file list, 18 lines.
- **R2** Every spike path is gone: `git ls-files evidence/P001-A.I/spike-project | wc -l` prints 0 and the folder does not
  exist; `git ls-files evidence/P001-A.F/spike.mjs evidence/P001-A.Q/spike.mjs evidence/P001-A.O/probe.mjs
  evidence/P001-A.S/spike.mjs` prints nothing, and `git log -1 --full-history --format=%h -- <path>` prints a closing commit for
  each of the four; `git ls-files | grep -iE 'spike|probe|scripts/p001'` equals T002's list less the 18 paths.
- **R3** The suite is unchanged by name: the test files (`git ls-files | grep -E '\.test\.|(^|/)test_' | sort`, 349 at 905a0c5)
  are the same before and after; `scripts/test/test-names.json` is not in W's diff; `node scripts/suite.mjs` before and after
  reports no "did not run" and no "not in test-names.json" problem, and the same `suite_ok`, `tests` and `known_red`.
- **R4** `node scripts/gate.mjs check`, `node scripts/summaries.mjs stale` and `node scripts/summaries.mjs check` exit 0 after
  the deletion and again after the merge.
- **R5** No other file changes: `git diff --name-status <D>^ <D> | grep -v '^D'` prints nothing; `git diff --name-only
  <base>...w-branch` lists only the 18 paths, `specs/P001-A.W/`, `evidence/P001-A.W/review.md`, `reports/P001-A.md` and
  `HANDOFF.md`; after the merge, the mark commit changes only `plan/progress.csv`.
- **R6** Every spike path is listed with its last commit and comes back: for each row of both tables above, `git cat-file -e
  <commit>:<path>` exits 0 at its last or tool commit; the deletion commit's message names 4be918d and the `git show` route.

Each commit passes the hygiene block of `specs/P001-A.W/plan.md` (`bash scripts/secret-scan.sh` with no argument: total hits 0).

## Out of scope and must not

- No edit of any reference, output, register entry or spec of another pocket (the references table); X checks the register
  (`reports/P001-A.md:33`).
- No deletion of O's or S's tool: each pocket does it (D-195 :722). W only checks.
- No deletion of the keep list, nor of the one-off tools in `evidence/` that are not spike code (open question 2).
- No new test, no production code, no register entry (D-170 already decided the deletion).

## Tests

No new test. The suite's names before and after are R3's lists: the test files list and `scripts/test/test-names.json` (19
files, 343 names at 905a0c5), with `node scripts/suite.mjs` judging that exactly those names ran. A doc pocket has no red log or
defect list.

## How success is measured

R1 to R6 pass, each by its command, pasted into `evidence/P001-A.W/review.md`; both Opus reviewers find no blocker or major; the
K2 trial's verdict for job 1 is recorded there; the pocket stays under its $11.25 cap.

## The head's rulings (13 Dec 2026)

Questions 1 to 5 take their defaults. W's diff stays the 18 deletions. Register :99 and :61, the three `mutations.py` tools and the
audit's sketches are named for P001-A.X. `build-times.txt` is not edited. A K2 miss is R1 failing, or either Opus reviewer finding
a blocker or major in the deletion commit. The verdict line goes in `evidence/P001-A.W/review.md` and W's report section. T002 waits
until O and S have merged into tribe.

## Assumptions

- A1 [inferred] O and S merge into tribe before T002 (the dependency in `reports/P001-A.md:32`); if not, W waits (no spec change).
- A2 [inferred] O's and S's outputs name their tool commit on line 1, as F's and Q's do (facts 4, 5).
- A3 [inferred] The 47 probe-named files are not spike code: each sits in production, test or old-app folders, and none is under
  `evidence/<id>/` as a tool.

## Open questions (each with a default, Rule 14)

1. Register :99 says the tree "is kept"; :61's counts read its path. Does W add an "Amended" line? Default: no; W's diff stays
   the 18 deletions, the counts re-run from 4be918d (fact 9), and X rules on the text.
2. Three one-off mutation tools stay in `evidence/` (`evidence/P001-A.A/mutations.py`, 210 lines; `evidence/P001-A.I/mutations.py`,
   304; `evidence/P001-A.PROG/mutations.py`, 605), the audit's sketches under `evidence/simplicity-audit/cut-tooling/`, and six more: `evidence/paused-2026-12-08/workflows/`
   `pocket-build.js`, `pocket-review.js` and `signin-decision.js`, `evidence/paused-2026-12-12/notes/crucial-final-edits.py` and
   `crucial-final-edits-cru.py`, and `evidence/simplicity-audit/cut-product/branches.cjs`. D-170
   :262 deletes one-off tools, but they are not spike code. Default: out of W; named for X.
3. `build-times.txt:41` tells a reader to copy the tree from the working tree. Default: the output is not edited; its :2-3 name
   4be918d, and this spec gives the `git archive` route.
4. What counts as a K2 miss is not documented here (register :1347 says only "first miss"). Default: R1 fails, or either Opus
   reviewer finds a blocker or major in the deletion commit.
5. Where the trial verdict is kept is not documented here. Default: one line in `evidence/P001-A.W/review.md` and in W's report
   section, "K2 job 1: passed" or "missed: <reason>".
