# P001-A.LINT · Lint is the law: one number per concern, one meter, no inline exceptions (version 1)

Phase P001-A (Build), pocket LINT. Born in D-176 (register :354-362); designed by D-200 (register :834-890), which amends
`docs/CLAUDE-DETAIL.md:113` and :125-141, D-166 and D-176. Ledger row `plan/progress.csv:30` (todo). Plan 04 row
`plan/04-builders-P001-P004.md:49`: tool script, L1, Opus 5.5 (xhigh), reviews by Opus 5.5 with both lens pairs, $45-110;
`plan/05-builders-all.csv:30` sets the cap (high and max) at $110. Crucial (D-208): kind 11, "any setting that the gate, lint,
scans, build or access rules read" (`plan/crucial-test.md:25`), and kind 12, the first git hook of the repository. Every line of
`tasks.md` is `[head]` or `[overview]`; nothing goes to the hands. Lines here are cited at 905a0c5, the tip of `tribe` when this
aim was written.

## Restatement

Today lint is one npm script: ESLint 9.39.5 with the recommended JS and typescript-eslint sets over `scripts`, `apps`, `packages`
and `db` (`package.json:20`, :32, :36; `eslint.config.mjs:1-10`), run by `make lint` inside `make verify` (`Makefile:5`, :12-13).
There is no number, no format check, no Python or shell lint in `make`, no git hook and no CI, while `docs/CLAUDE-DETAIL.md:126`
says lint runs at pre-commit and in CI and blocks the merge. LINT makes that line true as D-200 decided it:
- **one number per concern** in every language that exists now (TypeScript, JavaScript, Python, shell), none looser than its
  tool's default, counted on formatted code at one width, 100;
- **one meter**, lizard, for the code lines and complexity every report line gives (`docs/CLAUDE-DETAIL.md:113`);
- **no inline exceptions**: a suppression comment in any language fails; an exception is a per-file entry in `scripts/lint/`
  naming its D-NNN, with its register line;
- the gate is a git hook on commit and on merge, installed by one make target per checkout; CI only detects.

Files that fail today are not fixed by LINT: each gets a line `<path> <pocket>` in one list, `scripts/lint/skip.txt`, and its
owning pocket deletes the line in the commit that fixes the file. So no other pocket breaks when LINT lands.

**A person can:** run `make lint-tools` once in a checkout and then `make lint`, and get one message per problem that names its
fix (anyone); have a commit or a merge with a failing own file refused by the hook (anyone); run `make size` and read lizard's
code lines and complexity at two commits (a builder writing a report line); re-run every proof (a reviewer).

**Restatement for the owner (Hinglish, Rule 51; it goes into the next report, and work does not wait):** Lint ab kanoon hai. Har
cheez ke liye ek hi number, har language mein wahi: function ki complexity 8 tak, nesting 3 tak, function 40 line tak (tests mein
bhi), file 250 line tak, parameter 3 tak. Line ginne se pehle code ek hi width (100) pe format hota hai, taaki ginti sahi ho. Code
ki lambai aur complexity naapne ka ek hi meter hai: lizard. Code ke andar koi chhoot nahi: `eslint-disable`, `noqa`,
`prettier-ignore` jaisi line likhi to lint fail. Chhoot chahiye to `scripts/lint/` mein us file ki entry, D-number ke saath, aur
register mein uski line. Har commit aur har merge pe git hook lint chalayega; fail hua to commit nahi hoga. Jo purani files abhi
fail hoti hain, unka naam unke pocket ke saath ek list mein jayega; woh pocket file theek karega to line hat jayegi, isliye koi
doosra pocket nahi tootega. Kotlin ka lint baad mein (version 2), jab pehla Android module banega. Kharcha poore pocket ka $45 se
$110 tak.

## What is known

Today's lint and gate (measured at 905a0c5 unless a file and line is given):
- K1. The lint script runs ESLint with `--max-warnings 0` on `scripts`, `src` and `test` of `apps/api` and `apps/worker`, four packages' `src`,
  `packages/contracts/scripts` and `db` (`package.json:20`); devDependencies pin eslint and @eslint/js 9.39.5 (:32, :36).
- K2. The root config ignores `backend/`, `frontend/`, `mobile/`, `dist/` and the generated client, and turns `no-console` off
  (`eslint.config.mjs:5`, :9). It sets no number and no `noInlineConfig`.
- K3. `make verify` runs `lint` before `gate` (`Makefile:5`); `make lint` is `npm run -s lint` (:12-13); `make gate` is
  `node scripts/gate.mjs check` (:28-29).
- K4. `node scripts/gate.mjs check` does not run lint. It fails a production file changed since the phase base with no earlier
  red log (`scripts/gate.mjs:61`), and a `specs/*/defects/*.json` with no `evidence/<id>/mutations.json` ("never run", :119).
  A production path is any path under a listed prefix that is not a test folder, a `.test.` file or `dist/` (:18); `scripts/`
  is listed (`gate.config.json:23`); the base is a627e97 (:3). So every file under `scripts/lint/` is production, and
  `lint.mk`, `.githooks/`, `Makefile` and `package.json` are not.
- K5. At 905a0c5 the gate passes: `{"gate_ok":true,"phase":"P001-A","red_logs":188,"production_files_changed":19,"problems":[]}`.
- K6. The harness reads only `scripts/test/*.test.mjs`, not sub-folders (`scripts/suite.mjs:14`, :28). Tests under
  `scripts/test/lint/` run only when named.
- K7. progress.py's command whitelist accepts only `.test.mjs` files (`scripts/progress.py:213`, :329); the file has 642 raw
  lines (`wc -l`).
- K8. There is no `.githooks/`, no `.github/`, no root prettier, editorconfig or Ruff config; `core.hooksPath` is unset.
- K9. The main checkout's `node_modules` is a link whose target is gone (`test -e node_modules` fails); `npm run lint` cannot
  run there today.
- K10. On PATH: prettier (under the Node 22 install), ruff and mypy; no jscpd, lizard, shellcheck or shfmt (`command -v`).
- K11. Tracked lintable files outside `dist/` under `scripts`, `apps`, `packages` and `db`: 63 `.mjs`, 47 `.ts`, 5 `.py`, 13 `.sh`
  (`git ls-files`). The 10 tracked Kotlin files are all under `evidence/P001-A.I/spike-project/`, spike code D-200 choice 13
  leaves unlinted. No tracked `.js` file sits under `scripts`, `apps`, `packages` or `db`.
- K12. Inline escapes in those folders: 17 `eslint-disable` lines in 11 files (10 test files under `apps/` and `packages/`, and
  `scripts/ui-runner.mjs`); one `shellcheck disable`, line 5 of `scripts/p001/platform-facts.sh`, which D-216 decided (register
  :1101-1108); no `prettier-ignore`, `fmt:`, `noqa`, `type: ignore`, `@ts-` directive, `jscpd:ignore` or `lizard forgive`.
- K13. `apps/api/src` holds root files and `testing/`, and no part folder, so D-200's boundary zones generate none today.
- K14. Raw line counts over 250 under those folders: eight test files under `scripts/test/` (the largest
  `p001-progress.test.mjs`, 1,732) and `scripts/progress.py` (642).
- K15. The main clone has 11 worktrees and 10 local branches not merged into `tribe` (`git worktree list`,
  `git branch --no-merged tribe`).

The decision and the lab:
- K16. D-200's 35 choices fix every number, tool, pin and path version 1 uses (register :856-884); its three sub-versions are 1a
  (lint without a gate), 1b (the gate), 1c (the meter, CI and the records), each near 300 authored lines (M14, :883).
- K17. The lab's planted set (126 TS and 100 agent-pattern files, with `tools/expected.json`) and its probes are restorable with
  `git show 1395554:evidence/P001-A.LINT/lab/<path>` (`evidence/P001-A.LINT/lab/index.md:3`); its outputs are committed under
  `evidence/P001-A.LINT/lab/` (`planted.txt`, `probes.txt`, `own.txt`, `repo.txt`, `measurements.txt`, `registry.txt`,
  `detekt.txt`).
- K18. Each escape turns a failing check green: `// prettier-ignore`, `# fmt: off`, jscpd's markers (`probes.txt:45-65`),
  `#lizard forgive` (:67-72), a stray `sub/ruff.toml` with `ignore = ["ALL"]` under discovery (:74-83), a stray `.prettierignore`
  even with `--config` (:85-94), a suppression naming `D-99999` in the draft's budget.sh (:96-100), a described
  `@ts-expect-error` (:102-108), an `eslint-suppressions.json` (:110-125). The draft's tsc step passed without tsc
  (`measurements.txt:78-96`).
- K19. With git 2.43, `git merge --no-ff` commits past a failing pre-commit hook and a pre-merge-commit hook stops it
  (`measurements.txt:60-76`); with `core.hooksPath=.githooks` in the shared config, a linked worktree runs its own failing hook
  (`probes.txt:203-207`).
- K20. The lines "lint runs at pre-commit and in CI" (`docs/CLAUDE-DETAIL.md:126`) and "stricter than each tool's default" (:140)
  and "inline disable with a reason" (:141) are what D-200 amends (register :836).
- K21. D-226's L1 (register :1290-1296): spec, then tests first with red logs, then a planted-defect list run to 0 survivors;
  reviews as D-213 runs them (register :1061-1066): one reviewer per lens, then one new reviewer per lens on the fixed code (the
  fix check), a third only for a new blocker or major; a slice holds at most 400 changed production lines with their tests
  (:1308); a pocket fixes only blockers and majors (:1307).

## Base facts to re-measure at the build

The lab ran at older commits (502ef28 and the measured commits bab9f46, af68284, f75ebc2, f9d6da7, d4ed0ff; `index.md:3`).
Version 1 trusts none of its counts about this repository; T002 re-measures each at LINT's real base into
`evidence/P001-A.LINT/base.txt`, with the command printed before each output.

| # | fact the spec relies on | lab value | here, 905a0c5 |
|---|---|---|---|
| B1 | the own-file set (own, not inherited, under `scripts`, `apps`, `packages`, `db`) | 10 own JS files (`own.txt:23-49`) | K11's totals; own or inherited not measured |
| B2 | own files failing `prettier --check` at 100 | 10 of 10 (`own.txt:189-203`) | not measured |
| B3 | skip lines: folder lines plus file lines | 874 cut to 10 + 101 (`repo.txt:44-61`) | not measured |
| B4 | own ESLint problems under the version 1 config | 1,050, 305 in a file since replaced (`own.txt:53-72`) | not measured |
| B5 | `node_modules` links | all resolve to one old install (`repo.txt:95-127`) | the main checkout's is dangling (K9) |
| B6 | tools on PATH | ruff 0.16.9, mypy 2.3.1 (`repo.txt:129-136`) | K10 |
| B7 | progress.py's formatted code lines and whitelist | 530; `.test.mjs` and `.test.js` (`repo.txt:183-188`) | 642 raw; `.test.mjs` only (K7) |
| B8 | inline markers in own files | not listed | K12 |
| B9 | formatted functions over 40 lines; test files over 250 | 16; 5 (`own.txt:205-265`) | eight test files over 250 raw (K14) |
| B10 | jscpd clones at `-k 50 -l 4` | 1 (`own.txt:278-347`) | not measured |
| B11 | the full `make lint` time, which is the hook's latency | none | not measured |
| B12 | the in-flight tips whose files skip.txt must cover | the measured commits | K15 |
| B13 | tracked `.js` files a root `"type": "module"` reaches | ESM syntax (`repo.txt:171-181`) | K11 (none in own folders) |
| B14 | the pinned versions install and agree on the planted set | `planted.txt`, `own.txt:267-276` | not measured |
| B15 | part folders under `apps/api/src` | none at the lab | none (K13) |
| B16 | D-166's lines that D-200 cites | :162 and :182 (register :837) | D-166's heading is at :169 |

## Version 1's scope

Version 1 is D-200's version 1: 1a, 1b and 1c, built back to back (M14), for the four languages that have code now. It is the
smallest version that makes all three words true. 1a alone gives the numbers and the marker ban but no law; 1b makes them a gate;
the meter is 1c's `make size`. CI is in 1c only as a detector (M8) and may be dropped from the merge without blocking it.

- **1a, lint without a gate.** `scripts/lint/`: the ESLint config (moved from the root) with D-200's numbers, `noInlineConfig`,
  `ban-ts-comment`, the agent and test rules with their fix texts, the boundary-zone generator, D-194's scale rules; prettier,
  `ruff format` and `shfmt -d` as checks at 100; Ruff, mypy, ShellCheck 0.11.0 by `--rcfile`, jscpd; `budget.sh` (the marker
  grep, shell width, Python file caps); the generated tsc project; `skip.txt` and the commands that write it; `lint.mk`, so
  `make lint` runs all of it on one scope; exact pins (npm, and PyPI with hashes); root `"type": "module"`. If 1a passes about
  300 authored lines it splits by language (M14): 1a1 TS and JS with the shared scope, 1a2 Python and shell.
- **1b, the gate.** `make lint-tools` sets `core.hooksPath`; `.githooks/pre-commit` and `.githooks/pre-merge-commit`; `make lint`'s
  preflight; the gate-switch check; the register tie; skip.txt's no-growth rule once BASE has `.githooks/`.
- **1c, the meter, CI and the records.** `make size` with lizard 1.26.1; `.github/workflows/lint.yml`; `evidence/P001-A.LINT/rules.md`;
  the registry and OSV reads; `docs/CLAUDE-DETAIL.md:113` and :125-141 rewritten; the register lines.

Later versions, each a register line and its own small LINT version:
- **Version 2, Kotlin** (choice 13): at the first lasting `apps/android` module (P006-A.1B): detekt, compose-rules, ktlint at 100,
  Android Lint, Konsist, the Kotlin markers, the Gradle gate switches; the Kotlin numbers re-measured on planted Kotlin first.
- **knip** (M10): when the first own TS module is imported by another own module.
- **S314** (M11): Ruff's per-file ignore for `scripts/progress.py` when PROG's next version takes that file off skip.txt.
- **`.test.ts`** (choice 6): after PROG accepts `.test.ts`, drop the `*.test.mjs` exception and point the harness at both.
- **The JS block's end** (choice 6): `local/no-jsdoc-cast` and the JS-only block go once the last own `.mjs` converts.
- **ShellCheck 0.12.0** (choice 5): when shellcheck-py publishes it, or the release asset's published checksum is read and matches.

## Requirements

Each requirement has one test file under `scripts/test/lint/` (not production: `scripts/gate.mjs:18`; not in the harness: K6),
recorded red with `node scripts/redlog.mjs record P001-A.LINT --covers <files> -- <command>` before the files it covers exist or
change. Fixtures sit in `scripts/test/lint/planted/`, which `lint.mk` leaves out of the own-file list by name (M4). The lab's
planted set is restored from 1395554 (K17), not rewritten.

- **R1. One number per concern, at one width (1a; choices 1-3, 10-12, 15, 17, M6, M9).**
  - TS and JS: `complexity` 8 'modified', `max-depth` 3, `max-lines-per-function` 40 (tests too), `@typescript-eslint/max-params`
    3, `sonarjs/expression-complexity` 2, `max-lines` 250, `max-nested-callbacks` 3, `import-x/max-dependencies` 8.
  - Python: C901 8, PLR1702 3, PLR0915 20, max-args 3, PLR0916 3, max-locals 8; mypy `--strict`; 250 lines a file, except
    `scripts/progress.py` at 420 (a per-file cap in budget.sh naming D-166).
  - Off, as second measures: sonarjs/cognitive-complexity, PLR0912, PLR0911, `max-statements`, PLR0917.
  - Format: prettier 3.10.2 `--check` at printWidth 100, `ruff format --check` at 100, `shfmt -d` with explicit flags; budget.sh
    fails an own shell line over 100 columns. Nothing runs `--write`.
  - The agent and test rules and D-194's scale rules, each message naming its fix in D-200's words (choice 17, M9); the boundary
    zones per pair of part folders under `apps/api/src` (none today, K13); jscpd `-k 50 -l 4 --exit-code 1` on TS, JS, Python and
    shell.
  - *Test L1, `scripts/test/lint/numbers.test.mjs`:* every planted bad case fails with its rule id and, for a custom rule, its exact
    fix text; every `.ok` case passes, among them the 10-case switch over a union, a 7-variant match, a 6-variant match ending in
    `assert_never`, and `t05-fnlen.ok.ts`; a planted tree with two part folders fails a cross-part import and passes one through
    `api.ts`. Red: the config does not exist.
- **R2. No inline exception, and config only in `scripts/lint/` (1a; choices 14, M13).**
  - ESLint `linterOptions.noInlineConfig`; `@typescript-eslint/ban-ts-comment` bans `ts-expect-error`, `ts-ignore` and `ts-nocheck`.
  - One marker grep in budget.sh over every own file fails each marker of choice 14, whatever D-number it names.
  - An `eslint-suppressions.json` anywhere fails.
  - Each tool gets its config by path (`-c`, `--config`, `--ignore-path`, `--config-file`, `--rcfile`, shfmt flags, jscpd's path,
    `tsc -p`); a stray `ruff.toml`, `.prettierignore`, `.editorconfig` or ESLint config elsewhere changes no verdict.
  - *Test L2, `scripts/test/lint/escapes.test.mjs`:* each of K18's escapes, added to a failing planted file, leaves it failing.
    Red: today's lint ignores Python, shell and format, and honours inline config.
- **R3. One scope, and every tool fails closed (1a; M3-M5).**
  - `lint.mk` computes the own-file list once: lintable `git ls-files`, minus skip.txt, minus the planted folder.
  - Every tool runs from `node_modules/.bin` or the gitignored venv, never from PATH or npx.
  - tsc runs on a project generated from that list with `scripts/lint/tsconfig.json`'s options; its exit status decides and its
    output is never filtered.
  - *Test L3, `scripts/test/lint/scope.test.mjs`:* a skipped failing file passes and an unlisted one fails; a fake tool first on
    PATH is never called; with tsc removed `make lint` exits non-zero; a type error in a file a hand-kept include would miss fails.
- **R4. One list, and no new JS (1a for the list and the JS rule; 1b for the no-growth rule; choices 6-9, 20).**
  - `scripts/lint/skip.txt` is written by a committed command at LINT's real base: folder lines (choice 7) and one `<path> <pocket>`
    line for each own file that fails at the base or on a named in-flight tip (B12).
  - Once BASE has `.githooks/`, skip.txt gains no line (a removed line is fine), and a lintable file added under a listed folder
    fails, net of deletions and renames, with D-170's and D-195's fix text.
  - An own `.js`, `.mjs` or `.cjs` file added since BASE fails, except `*.test.mjs`; the root `package.json` has
    `"type": "module"`.
  - *Test L4, `scripts/test/lint/skip.test.mjs`:* in a temporary clone, each rule above fails its planted case and passes the
    allowed one (a deleted line, a rename, a `*.test.mjs`). Red: there is no list.
- **R5. The gate (1b; choices 18-20, M2, M3).**
  - `make lint-tools`, once per checkout (its install lands in 1a, the hooks path in 1b): removes a `node_modules` link (never its target), runs `npm ci` from that checkout's
    lock, installs the PyPI tools with `--require-hashes` into a gitignored venv, sets `core.hooksPath` to `.githooks`, and does
    nothing when both locks' stamps match.
  - `make lint` first fails, naming `make lint-tools`, when a tool is missing or differs from its lock, or `core.hooksPath` is not
    `.githooks`.
  - `.githooks/pre-commit` and `.githooks/pre-merge-commit` each run `exec make -s lint`.
  - The gate-switch check fails a missing `noInlineConfig`, `continue-on-error`, `ignoreFailures`, `abortOnError false` or a
    baseline in `scripts/lint/`, `lint.mk`, `.githooks/` and `.github/workflows/lint.yml`; the register tie fails any change since
    BASE to those files or to the lint packages' lines of `package.json` without a change to `plan/02-decision-register.md`
    (removed skip.txt lines aside).
  - *Test L5, `scripts/test/lint/gate.test.mjs`:* in a temporary clone with a linked worktree: a commit and a `git merge --no-ff`
    of a failing own file are refused in both; a dangling `node_modules` link (B5) is replaced and its target is untouched; each
    switch and each untied change fails. Red: there are no hooks.
- **R6. One meter (1c; choice 4).** `make size` runs `lizard -m` (1.26.1, hash-locked) on formatted own TS, JS and Python at two
  commits and prints code lines and CCN, total and highest function, for each; shell gets formatted line counts only.
  *Test L6, `scripts/test/lint/size.test.mjs`:* two planted commits give the known numbers. Red: there is no target.
- **R7. Detector and records (1c; M8, M12, choice 4).**
  - `.github/workflows/lint.yml` runs `make lint-tools` and `make lint BASE=<start of the pushed range>` on every push and pull
    request, actions pinned by commit SHA, nothing required; it is the last commit, and is dropped if the push is refused for the
    `workflows` permission, with the owner action recorded.
  - `evidence/P001-A.LINT/rules.md`, written by the planted run, gives each configured rule's number, default, planted case and own
    hits at the base; a rule with neither is dropped (`unicorn/max-nested-calls` now).
  - `docs/CLAUDE-DETAIL.md:113` and :125-141 say what D-200 decided.
  - *Test L7, `scripts/test/lint/records.test.mjs`:* every rule in the config has a rules.md row with a planted case or an own hit;
    the workflow passes the gate-switch check. Red: neither file exists.

## Planted defects

Lists per sub-version in `specs/P001-A.LINT/defects/` follow the test file that catches each defect (Rule 20, T010).
For the 1b refresh, D-200 keeps `1a-numbers.json` intact and divides `1a-escapes*.json`, `1a-scope*.json` and
`1a-skip*.json` by test name as mapped in the plan. The 1b and 1c defects use `1b.json` and `1c.json`. Each list is written
at that sub-version's final code and run once with `node scripts/mutate.mjs` into `evidence/<its id>/`
(`evidence/P001-A.LINT.mut-1a-numbers/` and so on) in the same commit series, never committed before its run (K4, "never
run"). Every defect must be caught (0 survivors); one no test can catch is named in the
simplify pass instead. Outline:
- Each escape D-200 measured (K18): the marker grep loses `prettier-ignore`, `fmt: off`, `jscpd:ignore` or `lizard forgive`;
  it accepts a marker that names a D-number; `noInlineConfig` is dropped; `ban-ts-comment` allows a described directive; an
  `eslint-suppressions.json` is honoured.
- A stray config: Ruff runs by discovery instead of `--config`; prettier loses `--ignore-path`; shfmt reads `.editorconfig`.
- A hook bypass: `.githooks/pre-merge-commit` is missing or exits 0; `make lint-tools` leaves `core.hooksPath` unset; the
  preflight passes a missing or unpinned tool; a tool falls back to PATH or npx.
- A number drifts: each number of R1 one looser; `max-lines-per-function` gets a test override; a dropped rule comes back on.
- Fail-open: the tsc step passes when tsc cannot run; its output is filtered; the own list is built twice.
- The list: skip.txt grows after BASE has `.githooks/`; a pattern line hides a whole folder; an added `.mjs` passes; a file under
  a listed folder passes.
- The gate: the register tie ignores `lint.mk` or `package.json`; the switch check misses `continue-on-error`; `make lint-tools`
  follows the `node_modules` link and deletes its target.
- The meter: `make size` counts raw lines; `#lizard forgive` is honoured.

## Known limits

- `git commit --no-verify`, or a checkout where `make lint-tools` never ran, skips the hook; `make lint`, `make verify` and CI
  catch it later, and no local check can stop it.
- Exceptions are reviewed by people: the register tie proves a register change happened, not that it is right.

## Out of scope (LINT must not)

- Kotlin, knip, S314 and the other later versions above.
- Fix, reformat or convert any file another pocket owns: such a file gets a skip line (choices 6, 20). LINT deletes nothing under
  `evidence/` (choice 9).
- A Claude Code hook (edit, Stop or SubagentStop), `permissions.deny` on lint files, an `F=` mode, a debt list, eslint-plugin-boundaries,
  llm-core or slop, a required CI check, a defusedxml dependency.
- Change `scripts/gate.mjs`, `gate.config.json` or the harness.

## Tests

| test | file | red before |
|---|---|---|
| L1 | `scripts/test/lint/numbers.test.mjs` | `scripts/lint/eslint.config.mjs`, `scripts/lint/ruff.toml`, `scripts/lint/budget.sh`, `lint.mk` |
| L2 | `scripts/test/lint/escapes.test.mjs` | the same, and `scripts/lint/plugin.ts` |
| L3 | `scripts/test/lint/scope.test.mjs` | `lint.mk`, `scripts/lint/tsconfig.json` |
| L4 | `scripts/test/lint/skip.test.mjs` | `scripts/lint/skip.txt`, its generator, `package.json` |
| L5 | `scripts/test/lint/gate.test.mjs` | `.githooks/`, `lint.mk`'s `lint-tools` and preflight |
| L6 | `scripts/test/lint/size.test.mjs` | `lint.mk`'s `size`, `scripts/lint/requirements.txt` |
| L7 | `scripts/test/lint/records.test.mjs` | `.github/workflows/lint.yml`, `evidence/P001-A.LINT/rules.md` |

Each file runs alone with `node --test`; the record command names them all (progress.py accepts `.test.mjs`, K7).

## How success is measured

- Each test file is red before the files it covers exist or change, with a red log in `evidence/redlogs/`; then all are green.
- Each defects list ends with 0 survivors.
- 1b is done only when `make lint` exits 0 on `tribe` with the hooks on (choice 20).
- Each sub-version's authored lines are counted (M14), and B11's hook latency is 10 runs with the median, the maximum and the load.
- Nothing else broke: at each merge, `node scripts/gate.mjs check`, both checks of `scripts/summaries.mjs` and
  `bash scripts/secret-scan.sh` pass, and `node scripts/suite.mjs` exits 0 with only its known-red items.

## Open questions (each with its default; work does not wait)

1. D-216 (register :1101-1108, decided after D-200) keeps a file-wide ShellCheck directive that choice 14's grep fails, and choice
   14 allows per-file entries only for ESLint, Ruff and mypy ("shell is rewritten instead"). *Default:* `scripts/p001/platform-facts.sh`
   gets a skip line under P001-A.A; 1a's register line asks the head to rule before P001-A.A's next version.
2. Review slices: one round per sub-version, or fewer. *Default:* one round per sub-version (two lenses, then the fix check), since
   each is its own slice of at most 400 changed production lines (register :1308).
3. Version 2's cost and the ledger: the $45-110 band covers the pocket, but version 2 waits for P006-A.1B, and its share is not
   documented here. *Default:* version 1 plans about $95 of the $110; `progress.py mark` follows 1c; version 2 gets its cap at
   P006-A.1B's change plan.
4. Which in-flight tips skip.txt covers (choice 8 says "the named in-flight tips"; no list is documented here). *Default:* every
   local branch not merged into `tribe` whose ledger row is not done at T002, each named with its commit in `base.txt`.
5. Whether `lint.mk`, `.githooks/` and `package.json` join `gate.config.json`'s production list, so the red-log gate covers them.
   *Default:* no change in version 1 (D-200 does not ask); the register tie (R5) and the kind 11 review cover them.

## The head's rulings (13 Dec 2026)

Q1 to Q5 take their defaults, with these words. Q1: `scripts/p001/platform-facts.sh` gets a skip line owned by P001-A.A; D-216 is
the later entry and stands for that file only until P001-A.A's next version rewrites it to pass ShellCheck with no directive
(choice 14), when the line goes. Q2: one round per sub-version, each a slice; under D-226 L1 a round is two independent Opus 5.5
reviewers (one per lens pair, Rule 69), and a fix check only after a blocker or major. Q3: version 1 plans about $95 of the $110;
`progress.py mark` follows 1c; version 2 is a named follow-up whose cap is set in P006-A.1B's change plan. Q4: every local branch
not merged into `tribe` whose ledger row is not done at T002, LINT's own excepted, each with its commit in `base.txt`. Q5: no
change in version 1. Machine: T002 and the tests-first steps run now; `npm ci`, the venv and every mutation run wait until no
other heavy or timing job runs here (the head's word). Hygiene: `bash scripts/secret-scan.sh` takes no `--staged` flag (it reads
any argument as a path); run it with no argument.

Rulings after T004 (13 Dec 2026, from the builder's stop at 558d7cf). R-a, gate: two known problems may stand on commits until
the merge: SUITE's mutation evidence and SUITE's card (`specs/P001-A.SUITE/CARD.md` older than `package.json`, and later
`Makefile`); after the last change to both files the head re-runs SUITE's list and refreshes the card, and commits both before any
merge. Any third problem stops the builder. R-b, size (M14, register :883): 1a measured 534 authored lines (479 code) over 13
files; it splits by language as M14 says, 1a1 TS and JS with the shared scope (about 460) and 1a2 Python and shell (about 77),
each its own commit; M14 gives no further split, so T007's simplify pass works on `scripts/lint/eslint.config.mjs`. Q2 is amended
for 1a only: one review round covers 1a1 and 1a2 together, since 1a2 alone is too small to pay for a round. R-c, fixtures and
tests: D-200 is the later and higher source than the lab set restored from 1395554 (K17), so a fixture or test that contradicts
a choice is corrected to it, each change named in the commit with its choice, and every changed test file is recorded red again
(config absent) before 1a lands: the no-inline-config cases assert ESLint 10's message and a failing exit, not a rule id (ESLint
10 gives none); `o-overrides` expects `max-nested-callbacks` 3 (choices 2 and 15: no test override); `t38-narrate` and
`t40-trivial` leave the bad-case loop for a named review-only list (D-200 leaves them to review); `t41-disable.ok.ts` becomes a
bad case (choice 14); `planted/agent/tsconfig.json` names its type roots by a relative path, never `<scratch>`; with no D-200
setting for `consistent-type-definitions`, the preset's default stands and the fixture that contradicts it changes. R-d, own
files: LINT's own files get no skip line (choices 8 and 9 give lines only to files failing at the base or on the named tips):
they pass at the switch; files under `scripts/test/` are test code under choice 6 and stay `.mjs`.
R-e (after T006's first half): the switch's change to `Makefile` stales P001-A.B's mutation evidence
(`evidence/P001-A.B.mut-make/`), the third known problem; the head re-runs B's list with SUITE's after the switch, and commits both
before any merge.

## Assumptions

- [assumed] git stays at 2.43 and Node at 24.22.3, the versions the lab measured; T002 prints both.
- [assumed] The registry still serves every pin of choice 16; `npm ci` and `pip --require-hashes` prove it at T004.
- [inferred, `scripts/gate.mjs:50-59`] A red log recorded while a file is absent covers its creation, as E's tasks did.
- [inferred, K4] Other pockets' later deletions of their skip.txt lines do not trip the gate, because LINT's red log covers the file.
- [assumed] Documents are as read on 13 Dec 2026.
