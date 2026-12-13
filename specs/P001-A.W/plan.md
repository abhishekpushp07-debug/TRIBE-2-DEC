# P001-A.W · Plan

A doc pocket at L3 (D-226): the deletion is K2 trial job 1, "edits from exact text" (register :1346-1348;
`plan/04-builders-P001-P004.md:218-224`). Sonnet 5.5 deletes from the exact list below with nothing to decide; the machine check
comes first; then two Opus 5.5 reviewers. A kind goes back to Opus at its first miss (:1347).

| File | Change |
|---|---|
| `evidence/P001-A.I/spike-project/` (18 files) | deleted in one commit (T003); `git show 4be918d:<path>` brings each back |
| `specs/P001-A.W/spec.md`, `plan.md`, `tasks.md` | this aim (T001); the Done notes later |
| `evidence/P001-A.W/review.md` | the machine check's output, both reviews, the rulings and the trial verdict (T004, T005) |
| `reports/P001-A.md`, `HANDOFF.md` | the fold's paste (T008) |
| `plan/progress.csv` | the mark, after the merge (T009) |

## The pre-check (T002, the head, at W's run)

`<base>` is tribe's tip at this step. In W's worktree, merge `<base>` into W's branch with `--no-ff` first, so the spec and the
merged O and S are both present; then:

```bash
grep -E '^P001-A\.(C|F|O|S),' plan/progress.csv                        # all four done; else stop: W waits (A1)
git ls-files evidence/P001-A.F evidence/P001-A.Q evidence/P001-A.O evidence/P001-A.S | grep -E '\.(mjs|js|sh|py)$'   # prints nothing
for p in evidence/P001-A.F/spike.mjs evidence/P001-A.Q/spike.mjs evidence/P001-A.O/probe.mjs evidence/P001-A.S/spike.mjs; do
  echo "$p deleted in $(git log -1 --full-history --format=%h -- "$p")"; done                       # four closing commits
head -1 evidence/P001-A.O/probe.txt evidence/P001-A.S/spike.txt                                     # each names its tool commit
git ls-files evidence/P001-A.I/spike-project | wc -l                                                 # 18, else stop and re-aim
git ls-files | grep -iE 'spike|probe|scripts/p001' | sort > <scratch>/named-before.txt
git ls-files | grep -E '\.test\.|(^|/)test_' | sort > <scratch>/tests-before.txt
git hash-object scripts/test/test-names.json > <scratch>/names-before.txt
node scripts/suite.mjs > <scratch>/suite-before.txt 2>&1; tail -1 <scratch>/suite-before.txt          # suite_ok, tests, known_red
sed -n '/# W delete list$/,/# end$/p' specs/P001-A.W/plan.md | sed -E 's/^> //; s/ \\$//' | grep '^evidence/' | sort > <scratch>/list.txt
diff <(git ls-files evidence/P001-A.I/spike-project | sort) <scratch>/list.txt                       # prints nothing
```

The head fills O's and S's rows of the spec's second table (tool commit, line count) in the same step, in the spec only.

## The K2 brief for Sonnet 5.5 (T003; give it exactly this, with the worktree path filled in)

> You work in the worktree `<worktree>` on its current branch. Do exactly these steps and nothing else. If any step prints
> something other than what it says, stop and report the output; do not fix anything.
>
> 1. `git status --porcelain` prints nothing.
> 2. Delete exactly these 18 files with one command:
>
> ```
> # W delete list
> git rm -q -- \
> evidence/P001-A.I/spike-project/androidApp/build.gradle.kts \
> evidence/P001-A.I/spike-project/androidApp/src/main/AndroidManifest.xml \
> evidence/P001-A.I/spike-project/androidApp/src/main/kotlin/dev/tribe/spike/MainActivity.kt \
> evidence/P001-A.I/spike-project/androidApp/src/main/res/values/strings.xml \
> evidence/P001-A.I/spike-project/baselineprofile/build.gradle.kts \
> evidence/P001-A.I/spike-project/baselineprofile/src/main/kotlin/dev/tribe/spike/baselineprofile/BaselineProfileGenerator.kt \
> evidence/P001-A.I/spike-project/build.gradle.kts \
> evidence/P001-A.I/spike-project/gradle.properties \
> evidence/P001-A.I/spike-project/gradle/libs.versions.toml \
> evidence/P001-A.I/spike-project/gradle/verification-metadata.xml \
> evidence/P001-A.I/spike-project/gradle/wrapper/gradle-wrapper.jar \
> evidence/P001-A.I/spike-project/gradle/wrapper/gradle-wrapper.properties \
> evidence/P001-A.I/spike-project/gradlew \
> evidence/P001-A.I/spike-project/macrobenchmark/build.gradle.kts \
> evidence/P001-A.I/spike-project/macrobenchmark/src/main/kotlin/dev/tribe/spike/macrobenchmark/StartupBenchmark.kt \
> evidence/P001-A.I/spike-project/settings.gradle.kts \
> evidence/P001-A.I/spike-project/shared/build.gradle.kts \
> evidence/P001-A.I/spike-project/shared/src/commonMain/kotlin/dev/tribe/spike/shared/Greeting.kt
> # end
> ```
>
> 3. `git diff --cached --name-only | wc -l` prints 18, and `test ! -e evidence/P001-A.I/spike-project && echo gone` prints
>    `gone`.
> 4. `bash scripts/secret-scan.sh` (no argument: it reads any argument as a path) reports total hits 0.
> 5. Commit with this message, then the attribution lines your session's instructions give, and nothing else:
>
> ```
> P001-A.W T003: delete I's spike tree, 18 files and 3,839 lines (D-170, D-195)
>
> The tree's last commit is 4be918d; git show 4be918d:evidence/P001-A.I/spike-project/<path> brings each file back.
> ```
>
> 6. Report the commit id and the output of `git show --stat --format=%s HEAD | tail -1`. Do not push, merge or run anything
>    else.

## The machine check (T004, the head, first; R1, R2, R5)

```bash
D=<the deletion commit>
diff <(git diff --name-only $D^ $D | sort) <scratch>/list.txt && echo "R1 ok"                         # changed files = the list
git diff --name-status $D^ $D | grep -v '^D' || echo "R5 deletion only"
test -z "$(git ls-files evidence/P001-A.I/spike-project)" && test ! -e evidence/P001-A.I/spike-project && echo "R2 tree gone"
diff <(git ls-files | grep -iE 'spike|probe|scripts/p001' | sort) <(comm -23 <scratch>/named-before.txt <scratch>/list.txt) && echo "R2 rest kept"
git log -1 --format=%B $D | grep -q 4be918d && echo "R6 message"
```

R1 failing is the trial's miss: the kind goes back to Opus, an Opus run redoes T003 from the same list (`[head-band]`), and the
K2 rows of plan 04 move to Opus (:224). The output goes into `evidence/P001-A.W/review.md` unchanged.

## Review (D-226: two Opus reviewers for a trial job, register :1347)

Two Opus 5.5 reviewers, each alone, on `<base>..<D>`, typed and graded (Rule 72) in `evidence/P001-A.W/review.md`; the head rules.
- **Reviewer 1, correctness:** the 18 paths against `git ls-tree -r --name-only 4be918d -- evidence/P001-A.I/spike-project`;
  18 files, 3,682 text lines and one binary re-measured at `<D>^`; each last commit (`git log -1 --format=%h -- <path>`); R6's `git cat-file -e`
  for every row of both tables; each keep-list proof; the references table against a fresh `rg -n spike-project`.
- **Reviewer 2, evasion and break it:** any other change (R5); a test, check, script or config that reads a deleted path (`rg`;
  run R3's suite and R4's three checks); a kept file that is spike code, or a deleted one with a live user; the rebuild route
  (`git archive 4be918d evidence/P001-A.I/spike-project | tar -t | wc -l` prints the 18 files and their folders).

A blocker or major in the deletion commit is a miss (open question 4). One fix pass, by Opus; a spec fix is the head's. At most
2 versions. Minors go to a follow-up pocket. The verdict line, "K2 job 1: passed" or "missed: <reason>", closes the file.

## Hygiene block (before every commit, on the staged files)

```bash
git diff --cached --name-only --diff-filter=AM | xargs -r node scripts/scan-logs.mjs
git diff --cached -U0 --diff-filter=AM | grep -niE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|/[t]mp/|/[h]ome/|/[r]oot/|[Pp][Rr][Oo][Xx][Yy]=|claude-[a-z]+-[0-9]' || echo clean
bash scripts/secret-scan.sh                                                                          # total hits 0
```

No scratch path, UUID, model id or secret goes into a commit; write "Opus 5.5" and "Sonnet 5.5". The deletion commit adds no
text, so only its secret scan applies.

## The fold (T007, T008)

- No register entry: D-170 decided the deletion (:261-262).
- `reports/P001-A.md`: W's section of at most 5 lines, with the delete list's totals, the last commit, the keep list and the
  trial verdict, and row W's report line of at most 160 characters (D-177); `HANDOFF.md`: one line. The head compares the paste
  with T007's text.
- Then R3 after (`tests-after`, the names hash, `node scripts/suite.mjs`), R4's three checks, merge into tribe with `--no-ff`,
  R4 again. After the merge, `python3 scripts/progress.py mark P001-A.W done`.

## Cost estimate per task group (D-213, D-226; list prices; Opus unless marked)

| Group | Tasks | Estimate |
|---|---|---|
| Aim | T001 (this version) | $5 |
| Run | T002 pre-check and before lists $0.50; T003 deletion $0.25 Sonnet 5.5; T004 machine check $0.25 | $0.75 and $0.25 Sonnet |
| Review | T005 two reviewers, $1 each; T006 fix pass $1 ($0 with no blocker or major) | $2 to $3 |
| Close | T007 proposals $0.50; T008 fold, merge and checks $0.75; T009 mark $0.25 | $1.50 |
| | **Total (T001 to T009)** | **about $9.25 Opus and $0.25 Sonnet; $10.50 with a fix pass** |

If the trial misses, Opus redoes T003 for about $0.50 more. The cap is $11.25, row P001-A.W's max in
`plan/05-builders-all.csv` (low $4, high $9). A group that reaches twice its line, or the pocket at the cap, stops; the head finds
out why before spending more.

## Risks

- O or S is late: W waits (A1); the spec does not change, since their tools are checked at T002.
- Sonnet deletes the folder instead of the list, or stages something else: R1 and R5 catch it; the trial has missed.
- The suite's results move for a reason that is not W's: R3 compares names and the known-red count, not timings.

Skills (rule 17, D-198): spec-kit (spec, plan, tasks first), lean-context (checks as command blocks).
