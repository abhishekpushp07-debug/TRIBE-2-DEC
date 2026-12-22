# P001-A.LINT · Plan (version 1)

No tables, endpoints or screens. Version 1 adds one config folder, one make include, two hooks and one workflow, changes three
root files, and converts or reformats no file another pocket owns. Sizes are estimates; each sub-version counts its authored
lines (M14). Files under `scripts/lint/` are production paths for the gate (`scripts/gate.mjs:18`, `gate.config.json:23`).

## Files

| sub-version | file | change |
|---|---|---|
| 1a | `scripts/lint/eslint.config.mjs` | moved from the root `eslint.config.mjs` (M13); D-200's TS and JS numbers, `noInlineConfig`, `ban-ts-comment`, the agent, test and scale rules, the zone generator (R1, R2) |
| 1a | `scripts/lint/plugin.ts`, `scripts/lint/agent-format.ts` | new (choice 6): the local rules with their fix texts, and the agent formatter: one line per problem with its fix |
| 1a | `scripts/lint/tsconfig.json` | new: the options of the generated tsc project, with erasableSyntaxOnly, verbatimModuleSyntax, allowImportingTsExtensions (R3) |
| 1a | `scripts/lint/ruff.toml`, `scripts/lint/mypy.ini`, `scripts/lint/shellcheckrc`, `scripts/lint/prettier.json`, `scripts/lint/prettierignore`, `scripts/lint/jscpd.json` | new: one file per tool, each passed by path (R1, R2) |
| 1a | `scripts/lint/budget.sh` | new: the marker grep, shell width 100, the Python file caps (420 for `scripts/progress.py`, naming D-166) |
| 1a | `scripts/lint/skip.txt`, `scripts/lint/skip.sh` | new: the list and the command that writes it at the real base (R4) |
| 1a | `scripts/lint/requirements.txt` | new: ruff 0.17.6, mypy 2.4.1, shellcheck-py 0.11.0.1, shfmt-py 4.3.0 with every dependency's hash (lizard joins in 1c) |
| 1a | `lint.mk`, `Makefile` | new include with `lint`, `lint-tools` (install only); the `lint` target includes it |
| 1a | `package.json`, `package-lock.json` | the pins of choice 16, exact; `"type": "module"`; the `lint` script calls the new config |
| 1a | `.gitignore` | the venv and the lock stamps |
| 1b | `lint.mk` | `lint-tools` sets `core.hooksPath`; the preflight; the gate-switch check; the register tie; skip.txt's no-growth and new-file rules |
| 1b | `scripts/lint/skip.sh` and `scripts/test/lint/gate-run.mjs` | Set up the temporary repositories used by the list generator and L2 through L5 with the same locks, stamps and hook path |
| 1b | `.githooks/pre-commit`, `.githooks/pre-merge-commit` | new: `exec make -s lint` each |
| 1c | `lint.mk`, `scripts/lint/requirements.txt` | `size`: `lizard -m` at two commits; lizard 1.26.1, pygments and pathspec with hashes |
| 1c | `docs/CLAUDE-DETAIL.md` | :113 and :125-141 as D-200 amends them |
| 1c | `.github/workflows/lint.yml` | new, the last commit: the detector (M8) |
| all | `scripts/test/lint/*.test.mjs`, `scripts/test/lint/planted/` | L1 to L7 and their fixtures, the planted set restored from 1395554 |
| all | `specs/P001-A.LINT/defects/1a-numbers.json`, `1a-escapes*.json`, `1a-scope*.json`, `1a-skip*.json`, `1b.json`, `1c.json` | each written at its final code and run in the same series, with the 1b refresh mapped below |
| all | `evidence/redlogs/P001-A.LINT.*`, `evidence/P001-A.LINT/` | red logs; `base.txt`, `rules.md`, `latency.txt`, `review.md`, `suite.txt`, `tests/` |
| all | `evidence/P001-A.LINT.mut-*/mutations.json` | one result for each list |

The paths for `plan/crucial-paths.txt` (D-208), added by whichever lands second, LINT's 1a fold or CRUCIAL's list:
`scripts/lint/`, `lint.mk`, `.githooks/`, `.github/workflows/lint.yml`, `scripts/test/lint/`, `specs/P001-A.LINT/defects/`,
`evidence/redlogs/P001-A.LINT.*`, `evidence/P001-A.LINT/`, `evidence/P001-A.LINT.mut-*/`.

## Order: config before code, and the gate green at every commit

1. **Base (T002).** Re-measure B1 to B16 at LINT's real base, `git merge-base HEAD tribe` after the latest pocket merge, into
   `evidence/P001-A.LINT/base.txt`. Name the in-flight tips (open question 4).
2. **1a, tests first.** Write L1 to L4 and record them red, covering every 1a file before it exists or changes.
3. **1a, pins.** `package.json` and its lock (choice 16), `"type": "module"` after B13 shows no `.js` it would break, and
   `scripts/lint/requirements.txt`. `npm ci` and the venv install pass in this worktree.
4. **1a, config.** Each tool's file in `scripts/lint/`, then `budget.sh`, then the generated tsc project. Nothing calls them yet,
   so the old `make lint` still decides.
5. **1a, the list.** Run `scripts/lint/skip.sh` at the base and on the named tips; commit `skip.txt`. Only then does `lint.mk`
   replace the `lint` target, and the old root config moves, in one commit. `make lint` must exit 0 at that commit.
6. **1a, simplify, defects, review, fold.** If 1a passed about 300 authored lines it was split by language at step 4 (M14).
7. **1b**, on 1a's merged tip: L5 red; preflight and the two checks in `lint.mk`; `lint-tools` sets `core.hooksPath`; then
   `.githooks/` last. The merge follows choice 20: at that merge the main checkout's tools are stale (K9), so the pre-merge-commit
   hook stops with "run `make lint-tools`, then `git commit`"; doing that refreshes the checkout and completes the merge. 1b is
   done only when `make lint` exits 0 on `tribe` with the hooks on.
8. **1c**, on 1b's merged tip: L6 and L7 red; lizard's pins and `size`; the planted run writes `rules.md`; the
   `docs/CLAUDE-DETAIL.md` lines; the workflow alone in the last commit.

## The hook design D-200 chose

- Git hooks, not Claude Code hooks (M2, M3; choices 18, 19): merges are local, only `tribe` is pushed, and sessions start outside
  the repository, so a settings hook would miss most commits (`evidence/P001-A.LINT/lab/repo.txt:84-98`).
- `.githooks/pre-commit` and `.githooks/pre-merge-commit`, each `exec make -s lint`. The second exists because `git merge --no-ff`
  commits past a failing pre-commit hook (K19).
- `make lint-tools` sets `core.hooksPath=.githooks` in the clone's shared config, so every linked worktree runs its own branch's
  hooks (K19). A branch without `.githooks/` runs none until it merges `tribe`.
- `make lint`'s preflight fails, naming `make lint-tools`, when a tool is missing or unpinned or the hooks path is wrong; `make
  verify` inherits it.
- No edit hook, no Stop or SubagentStop hook, no `permissions.deny`. CI detects (1c); it is never a required check.

## How version 1 lands without breaking other pockets

`node scripts/gate.mjs check` reads red logs, cards and mutation evidence, not lint (K4), so it stays green while:
- every production file LINT adds or changes, which means every `scripts/lint/` file, is covered by a red log recorded before it
  exists (`scripts/gate.mjs:50-61`);
- LINT changes no other pocket's production file: no reformat, no conversion; a failing file gets a skip line (choices 6, 20);
- no defects list is committed before its run (`scripts/gate.mjs:119`).

`make lint`, inside `make verify`, stays green because skip.txt lists every own file that fails at the base and on the named
in-flight tips, before the new target replaces the old one. The hooks come only with 1b, after `make lint` exits 0. A file an
in-flight branch adds after the list was written is linted at that branch's merge; the branch merges `tribe` first and makes the
file pass (choice 8). The merge notes of 1a and 1b tell every open worktree to run `make lint-tools` once, since the pins change.
LINT's tests sit in `scripts/test/lint/`, which the harness does not read (K6), so no other pocket's harness needs LINT's tools.

## Review (D-226 L1, with D-213's convergence)

Per sub-version, as its own slice (open question 2):
- one Opus 5.5 reviewer per lens on the build: correctness with a spec and fact check; evasion in normal work with break it and
  reproduce. Each gets the defects list, plants its own, tries K18's escapes by hand, and gets D-200's review-only questions
  (M12), question 16 as "does this version delete the skip.txt lines of the files it fixed?";
- one fix pass for blockers and majors only, test first with a red log; minors go to a follow-up;
- one new Opus 5.5 reviewer per lens on the fixed code, which is also the fix check; a third per lens only for a new blocker or
  major, until dry.

Findings are typed and graded (Rule 72) in `evidence/P001-A.LINT/review.md`, and the head rules on them.

## Hygiene before every commit

- `bash scripts/secret-scan.sh` on the staged files reports total hits 0.
- No scratch path, UUID, model id or secret in any committed file; the models are written "Opus 5.5" and "Sonnet 5.5".
- `node scripts/gate.mjs check`, `node scripts/summaries.mjs stale` and `node scripts/summaries.mjs check` pass.
- From 1b on, the commit passes its own hook; a change to `scripts/lint/`, `lint.mk`, `.githooks/` or the workflow carries its
  register line.

## Cost (D-226; Opus 5.5 at list prices, estimates)

The pocket's band is $45-110 (`plan/04-builders-P001-P004.md:49`); the cap is $110 (`plan/05-builders-all.csv:30`). Version 1's
share is about $95, or about $70 with no fix pass; the rest is for the small later versions. Version 2 is not costed here (open
question 3).

| task | tag | estimate |
|---|---|---|
| T001 spec, plan, tasks | head | $8 |
| T002 base re-measure | head | $3 |
| 1a: tests red, pins, config, list, simplify, defects run | head | $16 |
| 1a: review, two lenses; fix pass; fix check; fold | overview, head | $16 |
| 1b: tests red, gate, hooks, defects run | head | $10 |
| 1b: review, fix pass, fix check, fold and the choice 20 merge | overview, head | $14 |
| 1c: tests red, meter, records, workflow, defects run | head | $8 |
| 1c: review, fix pass, fix check, fold, record and mark | overview, head | $14 |
| hook latency, suite and the final checks | head | $6 |

At the cap the agent stops and commits what it has (D-226). Wall time: one npm install of about 177 MB per checkout
(`evidence/P001-A.LINT/lab/repo.txt:138-163`); one mutation run per list.

## Fold at each merge

- Register: one line per sub-version (the register tie needs it), each naming what it set; the next id at 905a0c5 is D-228.
- `reports/P001-A.md`: LINT's section at most 5 lines naming its evidence files, then one report line of at most 160 characters
  (D-177), with the Hinglish restatement after 1c.
- `HANDOFF.md`: "run `make lint-tools` once in each checkout" after 1a and 1b.

Skills (rule 17, D-198): spec-kit (spec, plan and tasks first), lean-context (bulk reads and checks in scripts).

## Simplify pass 1a

T007, over `lint.mk`, `scripts/lint/` and `scripts/test/lint/*.mjs` (D15, D16). Every test and number of R1 is unchanged;
`make lint` exits 0 and L1 to L4 pass after it.
- `scripts/lint/eslint.config.mjs`: the 20 `...on(prefix, [...])` spreads are one list `ON` of the same 50 full rule ids, and
  the helper `on` goes: one place to read, and a search for a rule id such as `unicorn/no-useless-else` finds its line. The
  resolved config is the same block for block; the file has 217 lines, was 235.
- `scripts/lint/eslint.config.mjs`: the `ignores` block is cut: lint.mk's list already leaves out `dist/`, ESLint skips
  `node_modules/` by default, and no test lints a folder that holds either.
- `scripts/lint/eslint.config.mjs`: `reportUnusedDisableDirectives: "error"` is cut: under `noInlineConfig` ESLint applies no
  directive, so none is ever unused (measured: an unused `eslint-disable-line` gives only the noInlineConfig warning).
- `lint.mk`: `--no-warn-ignored` is cut with the ignores block: no own file is ignored, and if one were, its warning would fail
  `--max-warnings 0` (closed, not open).
- `lint.mk`: names say what they hold: `PY`, the venv's bin beside `PYF`, the files, is `VENV`; `TSJS`, `PYF` and `SHF` are
  `OWN_TS_JS`, `OWN_PY` and `OWN_SH`; `ADDED` and `NEWJS` are `ADDED_JS` and `NEW_JS`; `.lint/none.json` is
  `.lint/no-suppressions.json`.
- `scripts/lint/budget.sh`: the marker parts `m1`, `m2` and `m3` are one list `words`, built with `+=` as `inline` is.
- `scripts/test/lint/lint-run.mjs`: the planted-file reader (`lab` in L2, and `complex` in L2, L3 and L4) is one `planted(p)`
  and one `complex()`; `VENV`, used only in that file, is no longer exported (`pytool` was cut too, and is exported
  again for L1's width test, below).

Kept, because:
- `numbers.test.mjs` repeats the skip fix text of `eslint.config.mjs`: a test that imported the text it checks would prove
  nothing.
- `typeRoots` in `scripts/lint/tsconfig.json`: a generated project outside the root (L1's tsc test writes one in the OS temp
  folder) finds `@types/node` only through it.
- lint.mk's stop on a missing `skip.txt`: without it awk prints nothing, the own list is empty, and `make lint` passes with
  nothing linted.
- both suppression defences: `--suppressions-location .lint/no-suppressions.json` keeps an untracked `eslint-suppressions.json`,
  which `git ls-files` cannot see, from hiding a problem; the `git ls-files` check fails a tracked one (R2).
- `L` in lint.mk, one letter for `scripts/lint`, used 19 times beside `BIN` and `VENV`: a longer name only lengthens recipe
  lines.
- skip.sh's rounds and its `importers` step: L4's test and the real list need both (tsc fails a file through what it imports).
- the JS-only block and `local/no-jsdoc-cast`: own `.mjs` files remain until choice 6's end.

Defects list `specs/P001-A.LINT/defects/1a.json` (since T010 the four lists `1a-numbers.json`, `1a-escapes.json`, `1a-scope.json` and `1a-skip.json`):
50 defects at this code, from the outline's 1a items, run once into `evidence/P001-A.LINT.mut-1a/` (50 planted, 50 caught,
0 survived; that list and its evidence were deleted at T010). By group: K18's escapes 9; the stray configs 3 (Ruff by
discovery, prettier without `--ignore-path`, shfmt with no flags); a tool from PATH or npx 3; a number drifts 24 (R1's 14
lint numbers each one looser, prettier's and ruff format's widths, the shell width, the two Python caps, jscpd's `-k` and
`-l`, a test override of `max-lines-per-function`, and `max-statements` and PLR0911 back on); fail-open 5 (tsc skipped when
missing, its status ignored, its output filtered, a hand-kept include, ESLint's own file list); the list 6 (a skip line read
as a regex, as a prefix, a folder line unanchored; an added `.mjs` not listed, an added JS file named but passing, new files
counted from HEAD). Its command names the four test files: Node 24.22.3 reads `node --test scripts/test/lint/` as a module
path and fails.

A trial first planted each defect alone against the test file meant to catch it; 14 survived, each because a second defence
still failed the planted file or no case sat at the number's edge. Each got a test first, recorded red with its defect planted
by hand (`evidence/redlogs/P001-A.LINT.r1` to `.r7`), then joined the list:
- the marker grep losing lizard forgive or jscpd:ignore, or passing a marker that names a D-number: L2's cases still failed on
  ruff's C901, on `--ignore-noqa` and noInlineConfig, and on tsc's `noUncheckedIndexedAccess` errors in the jscpd pair
  (jscpd 5.4.3 does honour the markers); now budget.sh must name each of choice 14's 16 markers alone in a clean file (r1).
- `ban-ts-comment` allowing a described directive: the marker grep still failed the case; now ESLint alone must (r2).
- a tracked `eslint-suppressions.json` named but passing: ESLint still failed `c.ts`; now the file alone must fail (r3).
- a test override of `max-lines-per-function`: no test file had a long function; the 40 and 41 cases now run as `.test.ts`
  too (r4).
- prettier's and ruff format's widths at 101: the planted wide lines had 111 to 122 columns; now 100 passes and 101 fails
  (r5).
- jscpd at `-k 51` or `-l 5`: no case sat at the edge; now its smallest reported clone fails (measured: jscpd 5.4.3 reports a
  clone of T tokens at `-k` T - 1 and below), and one a token or a line short passes (r6).
- a skip line read as a regex or a prefix, or a folder line unanchored: no case had a line that is not exact; now
  `scripts/zz`, `scripts/zz/*.ts` and `zz/` hide nothing (r7).

Named, not planted:
- `sonarjs/cognitive-complexity` back on: the reviewers' case reaches 19 inside complexity 8 and depth 3, so T009 plants it
  (`cognitive-complexity-on`, below). `max-statements` and PLR0911 also stand for "a dropped rule comes back on".
- PLR0912 and PLR0917 back on (a gap, accepted): no planted Python case reaches their defaults (12 branches, 5 positional
  arguments); 1c's `rules.md` gives each rule's planted case.
- "the preflight passes a missing or unpinned tool": 1a has no preflight (R5, 1b). A missing tool fails where it is called,
  planted as `tsc-skipped-when-missing`; `lint-tools`' install has no 1a test (L5 covers it), so its defects are for 1b.
- "a file under a listed folder passes": in 1a a folder line hides its folder by choice 7; the rule that fails a new file
  there is 1b's (L4's todo test). 1a's folder matching is planted (`skip-folder-unanchored`).

For 1b/1c, left out of this list:
- 1b: `.githooks/pre-merge-commit` missing or exiting 0; `make lint-tools` leaving `core.hooksPath` unset; the preflight
  passing a missing or unpinned tool; `lint-tools` installing unpinned (`npm install`, pip without `--require-hashes`) or
  following the `node_modules` link and deleting its target; skip.txt growing after BASE has `.githooks/`; a file added
  under a listed folder passing; the register tie ignoring `lint.mk` or `package.json`; the switch check missing
  `continue-on-error`.
- 1c: `make size` counting raw lines; `#lizard forgive` honoured by lizard.

## 1a fix pass (T009)

The answers to T008's findings, as the head ruled (`evidence/P001-A.LINT/review.md`). Tests first: red logs
`evidence/redlogs/P001-A.LINT.r8` to `.r11` (one per test file, the untested defences planted by hand) and `.r12` (L3's shell
width). One line per change:
- `lint.mk`: the own list stops make when `git ls-files` fails (`.SHELLSTATUS`), naming the failure and its fix (L8C-1).
- `lint.mk`: BASE is `git merge-base HEAD tribe` with no fallback to HEAD, and the recipe fails a BASE git cannot resolve
  (L8C-20).
- `lint.mk`: the added-JS list runs with `--no-renames`, so a `.mjs` moved into own code counts as added (L8E-10).
- `lint.mk`: `override` on `L`, `BIN`, `VENV`, `OWN` and every list made from it; only BASE is settable (L8E-21).
- `lint.mk`: an own `.bash` file, or one with no dot in its name and a sh or bash shebang, joins `OWN_SH` (L8E-7).
- `lint.mk`: an own `.mts`, `.cts`, `.cjs`, `.tsx`, `.jsx` or `.pyi` fails as a type choice 6 does not allow (L8E-7, L8E-1).
- `lint.mk`: an own `package.json` without `"type": "module"` fails, with the TS1287 reason and its fix (L8E-1).
- `scripts/lint/budget.sh`: the marker grep ignores letter case and finds a directive anywhere after a comment sign (L8C-12).
- `scripts/lint/budget.sh`: `yapf: disable`, `yapf: enable` and ShellCheck's `disable` with keys before it join the words
  (L8C-2, L8C-3).
- `scripts/lint/budget.sh`: the shell width also reads `.bash` files and the extensionless scripts lint.mk lists (L8E-7).
- `scripts/lint/eslint.config.mjs`: the skip ban adds `t.skip()`, `t.todo()`, `.expectFailure()` in a test's callback, a
  subtest's options and, in a file importing `node:test`, an options object held in a variable (L8C-4, L8E-2, L8E-16).
- `scripts/lint/eslint.config.mjs`: the stub ban catches `Error(...)` without `new` and a template string (L8E-3).
- `scripts/lint/eslint.config.mjs`: the catch rule fails an empty array, string or object return and `.catch(() => <literal>)`
  (L8E-4).
- `scripts/lint/eslint.config.mjs`: an import specifier ending in `Sync` fails in apps/api/src (L8E-22).
- `scripts/lint/eslint.config.mjs`: `max-dependencies` counts type imports again (no `ignoreTypeImports`) (L8C-16).
- `scripts/lint/eslint.config.mjs`: `restrict-template-expressions` gets the preset's six options, `allowNumber` true (L8E-17).
- `scripts/lint/eslint.config.mjs`: the default-export exemption names `eslint.config.mjs` and `agent-format.ts`, not
  `*.config.*` (L8E-23).
- `scripts/lint/plugin.ts`: `local/no-jsdoc-cast` finds `@type {…}` anywhere in a JSDoc block, over lines (L8E-9).
- `scripts/lint/ruff.toml`: TID251 bans `typing.cast` and `typing.no_type_check`, each with its fix text (L8E-8).
- `scripts/lint/jscpd.json`: `gitignore` and `noSymlinks`, which jscpd 5.4.3 does not read, are deleted (L8C-19).
- `scripts/lint/skip.sh`: `plan/` is read like the four own folders, so `plan/tools/builders-plan.py` gets a file line
  (`none`: no commit touching it at the base names a pocket) in place of the folder line (L8C-21).
- `scripts/lint/skip.sh`: it lists the new types and own `package.json` files; skip.txt gains the seven workspace
  `package.json` lines (L8E-1).
- `scripts/test/lint/`: L1 asserts every custom fix text per planted line (`planted/fix-texts.json`), D-194's scale rules
  among them (`planted/probes/bnd/apps/api/src/scale/`), with planted cases for each new form (L8C-13, L8C-14).
- `scripts/test/lint/`: L1 plants `s-cognitive-complexity-19.ts` with nothing expected, so the rule back on fails (L8C-17).
- `scripts/test/lint/`: L2 pins `--ignore-noqa`, `--no-editorconfig`, ShellCheck's `--rcfile` and its step, jscpd's `-c`, the
  banned-api and the new marker forms (L8C-7, L8C-8, L8C-9, L8C-12).
- `scripts/test/lint/`: L3 adds a `.py` to the fake-PATH case and cases for mypy strict, `checkJs`, `.mjs` in each list, a
  failing `git ls-files`, shell by shebang and the `OWN=` overrides (L8C-5, L8C-6, L8C-10, L8C-11).
- `scripts/test/lint/skip.test.mjs`: its two todo tests leave (their names are T012's), and cases for BASE, `git mv`,
  `package.json` and the six types join (L8E-2).
- `specs/P001-A.LINT/defects/1a.json` (since T010 the four lists `1a-numbers.json`, `1a-escapes.json`, `1a-scope.json` and `1a-skip.json`): 46
  defects join, one per fix, 96 in all; the command ran the four files with `--test-concurrency=4` (was 1), so one run of 98
  was about 3 hours, not 5. The run: 96 planted, 96 caught, 0 survived, no timeout (that evidence was deleted at T010).

## Decorators (14 Dec)

Test (L3, `scripts/test/lint/scope.test.mjs`): "an own .ts with legacy method and parameter decorators passes tsc
(experimentalDecorators, P002-A.E Q1)". Red log: `evidence/redlogs/P001-A.LINT.r13`, TS1241 and TS1206 from tsc.
Run: the defect `tsc-no-experimental-decorators` joins `defects/1a.json` (97 in all; since T010 in `1a-scope.json`); the
fix adds only that option. It ran with the rest after the T010 fix round (head ruling, 14 Dec), in "1a fix round (T010)".

## 1a fix round (T010)

The fix check (two new Opus 5.5 reviewers, `evidence/P001-A.LINT/review.md`, "T010") found 13 majors and 7 minors; the head
ruled on 14 Dec. Each change, test first (red logs `evidence/redlogs/P001-A.LINT.r14` to `.r18`, recorded against 615a800's
code; for the pins of code that already held, with the reviewers' plants applied by hand, as each log's uncommitted list
shows):
- `scripts/lint/eslint.config.mjs`: in a test file (one that imports `node:test`), any call of a member named skip, todo or
  expectFailure fails wherever it sits, and the options argument of test, it, describe or suite must be an object literal
  written in place (an identifier, member, call, `as const` or `satisfies` there fails, with its own fix text); this
  replaces the held-options forms, and the callback form it covers leaves (L10E-1, L10C-4, L10E-8).
- `scripts/lint/eslint.config.mjs`: `no-restricted-imports` bans node:test's `skip`, `todo`, `only` and `expectFailure`;
  ESLint 10 reports a namespace import of node:test under the same importNames, so it fails too (L10E-10).
- `scripts/lint/eslint.config.mjs`: the stub ban reads `/not (yet )?implemented|unimplemented/i` under any callee whose name
  ends in `Error` (L10E-2).
- `scripts/lint/eslint.config.mjs`: a `.catch` callback and `.then`'s second argument fail by an arrow's literal or empty
  body, or by their block's last return of one (L10E-3, L10C-1, L10E-9).
- `lint.mk`: every own file whose first line is a shebang is listed, its `\r` dropped first (L10C-6); a shebang that does
  not fit its type (sh or bash with no extension, `.sh` or `.bash`; python with `.py`; node with `.ts`) fails with its fix
  text, and the marker grep still reads the file (L10E-4). The awk prints such a file with a leading `!`; `OWN` drops the
  mark and `OWN_SHEBANG` keeps the marked ones, which leave `OWN_SH`.
- `lint.mk`: `override SHELL` (L10E-11; OWN_PY and OWN_SH already were). A make older than 4.2 stops with "GNU make 4.2 or
  newer is needed" (L10C-7): make sets `.SHELLSTATUS` as an override variable, so no test can take it away; the guard reads
  `MAKE_VERSION`, which a command line can set, and L3 runs `make lint MAKE_VERSION=3.81`.
- `lint.mk` (a line T009 owed, L10C-2): jscpd reads `$(OWN_TS_JS) $(OWN_PY) $(OWN_SH)`, not `$(OWN)`, since T009, so a
  package.json or a banned type never reaches it; L2 now names a TS, a Python and a `.sh` clone pair.
- `scripts/lint/mypy.ini`: `disallow_any_explicit = True` (L10E-5).
- `scripts/lint/budget.sh`: its comment on dotless files follows lint.mk (no code change).
- `scripts/test/lint/`: L1's t16b, t37b and t51b gain the ruled lines and t51c holds the node:test imports, each asserted
  with its text in `planted/fix-texts.json` (t51b's held variable line now fails at the call, line 9, not at line 8); L2's
  jscpd case adds a TS pair and a `.sh` pair; L3's shell case adds three shebangs with flags, a CRLF one and a `.bash` with
  no shebang, its override case adds `OWN_PY=`, `OWN_SH=` and `SHELL=/bin/true`, each read by the tool's own line, and it
  adds the make version case and an explicit Any; L4 adds `"type": "commonjs"` and a shebang case. r18 re-records L3 after
  its `OWN_PY=` run learnt that Ruff's concise format names the rule (`unused-import`), not its code.
- L10C-9 (skip.sh and extensionless scripts) is follow-up 6 for 1b; it fails closed.

The lists (rule 20): `specs/P001-A.LINT/defects/1a.json` split into `1a-numbers.json`, `1a-escapes.json`, `1a-scope.json`
and `1a-skip.json`, one per test file that catches each defect, each run alone with only its file, `--test-concurrency=1`,
and the binds it reads (`lint-run.mjs`; for L1 also `planted/fix-texts.json` and `planted/expected.json`). Measured reason:
the four files take 34.7 s, 119.3 s, 76.6 s and 71.2 s alone (load 4 to 6), so one file per defect is about 1.8 hours of
work against 3.1 hours for all four per defect, and a later change re-runs only the lists whose files it touches. This
round's 29 defects join the list of their file: numbers 13 (both reviewer `.catch` plants, the arrow-only skip plant, a
helper's skip, the options rule three ways, the node:test imports, three stub forms, the block return and `.then`), escapes
3 (jscpd without the TS and JS list, without the shell list, with Python alone), scope 8 (shebang flags, a `.bash` shebang,
CRLF, `override` on OWN_PY, OWN_SH and SHELL, the make version, explicit Any), skip 5 (`"commonjs"`, the shebang check, the
marker grep on a marked file, a python and a node shebang on any type). Eight defects whose code moved read the new code,
and banned-mts-allowed's covers reads as L10C-8 has it.

The run, once, at the final code (code at 491c9e3; scope at 6cb6959, the other three at a38fd37, whose lists differ only
by the move below), two lists at a time, each in its own detached worktree: `1a-scope.json` 31 planted, 31 caught, 0 survived (41.5 min, beside escapes); `1a-numbers.json` 55, 55, 0
(30.6 min); `1a-escapes.json` 23, 23, 0 (43.0 min); `1a-skip.json` 17, 17, 0 (18.7 min, beside escapes). The first escapes run read
`no-inline-config-dropped` as survived: through `make lint` the marker grep still names the file whose eslint-disable
ESLint would honour, so L2 passes; L1's inline config case asserts ESLint's own message (as in the T007 run), so the defect
moved to `1a-numbers.json` and only escapes and numbers ran again (the numbers run on the old list, and skip, had just
started; both were stopped and restarted). Evidence: `evidence/P001-A.LINT.mut-1a-numbers/`, `-1a-escapes/`, `-1a-scope/`, `-1a-skip/`.

## 1a fix round 3 (T010)

The narrow check (one new Opus 5.5 reviewer, `evidence/P001-A.LINT/review.md`, "T010 round 3") found 5 majors and 4 minors,
and its twelve plants on the new code (P1 to P12) all lived; the head ruled on 14 Dec. Each change, test first (red logs
`evidence/redlogs/P001-A.LINT.r19` to `.r22`, recorded against f35fbf2's code: r19 with no plant, for the new rules' fail
cases; r20 to r22 with the narrow check's plants applied by hand, for the pins of code that already held, as each log's
uncommitted list shows):
- `scripts/lint/eslint.config.mjs` (ruling 1, L11-1): 615a800's declaration selector is back in `call()`: in a test file, a
  skip, todo, only or expectFailure key in an object held in a variable fails at the declaration, so `test(o, fn)`,
  `describe(o, fn)` and `t.test(o, fn)` fail wherever the call reads it. In a test file, a spread in inline options and a
  test, it, describe, suite or `t.test` call with more than 3 arguments fail with the options text. The held check still
  reads only a 2- or 3-argument call's second argument, so `test(c.name, fn)` and `for (const name of names) test(name, fn)`
  pass.
- `scripts/lint/eslint.config.mjs` (ruling 6, L11-6): a thrown callee ending in `Exception` reads its message as one ending
  in `Error` does, and one named `/NotImplemented|Unimplemented/i` fails with or without a message;
  `throw new BadRequestException("bad input")` passes.
- `scripts/lint/eslint.config.mjs` (ruling 7, L11-8): in the `.catch` and `.then` rule, a negative number literal and any
  `void` expression are empty values, by arrow body and by return; `.catch((e) => handle(e))` passes.
- `scripts/lint/eslint.config.mjs` (found while applying ruling 3): the callback rule reads any return written in the block,
  not only the last one. `:last-child` let only `return null; function f() {}` pass, and plant P3 (dropping it) changed
  nothing a pass case can hold: the ruled `.catch((e) => { if (gone(e)) return null; throw e; })` keeps its return under an
  `if`, which the rule never reads, so it passes with P3 applied and without (measured). The defect
  `catch-return-last-only` puts `:last-child` back and t16b:55 catches it; `catch-return-any-depth` reads a return at any
  depth and the ruled `.ok` case catches it.
- `scripts/test/lint/`: L1's t51b, t51c, t37b and t16b gain the ruled fail cases, each line held in `planted/fix-texts.json`
  (t51b:8 fails at the declaration again, t51b:26 reads "logical"), and four `.ok` files hold the pass sides:
  `t16b-catchempty.ok.ts` (the narrowing `.catch`, `.then`'s success callback, `.catch((e) => handle(e))`),
  `t37b-stubforms.ok.ts` (`BadRequestException("bad input")`), `t51d-tables.ok.test.ts` (table-driven names, options in
  place in a 3-argument call) and `t51e-pagination.ok.ts` (`.skip()`, `.todo()` and `{ skip: 10, take: 20 }` in a file that
  is no test). L3's version case runs make 3.81, 4.1, 4.1.1 (each stops with the guard's message) and 4.2 (runs lint, exit
  0), and its shell case adds `.githooks/pre-commit`. L4's shebang case passes `-S node --experimental-strip-types` on a
  `.ts`, `python3.13` and `/usr/bin/python3 -u` on a `.py` and an empty `.gitkeep` that git lists right after a shebang
  file, and holds the whole fix text.
- `lint.mk` and `scripts/lint/mypy.ini` are unchanged. L11-7 and L11-9 are follow-ups 7 and 8 for 1b.

The lists (R-g): each rule this round adds or changes has a pass-side and a fail-side case and a defect against each, and
each of P1 to P12 is a defect in the list of the file that catches it (P3 as above). `1a-numbers.json` gains 21 (P1, P2,
P4, P5, P6; the declaration, spread and 4th-argument rules, each both sides; the held check on a first argument; the stub
name and the `Exception` message, each both sides; `-1`, `void` and a call counted as empty; the return at any depth and the
last return only), `1a-scope.json` 3 (P7, the guard taking 4.2, P8) and `1a-skip.json` 4 (P9 to P12): 76, 23, 34 and 21.
Seven numbers defects whose code moved read the new code (the subtest option, the stub call and subclass forms, both arrow
narrowings, the block return, the two-argument held options).

The run, once, at e1f7ac9 (code at 5402bb3), only the four lists the gate called stale (each binds a file this round changed),
two at a time, each in its own detached worktree, each at `--test-concurrency=1`: `1a-escapes.json` 23 planted, 23 caught,
0 survived (43.3 min, then skip in the same worktree), `1a-scope.json` 34, 34, 0 (50.0 min, then numbers), `1a-skip.json`
21, 21, 0 (25.2 min) and `1a-numbers.json` 76, 76, 0 (38.3 min), no timeout. Evidence: `evidence/P001-A.LINT.mut-1a-numbers/`,
`-1a-escapes/`, `-1a-scope/`, `-1a-skip/`.


## 1b verification (T012 to T014)

For M14, `git diff --numstat 73ae061 -- .githooks lint.mk scripts/lint scripts/test/lint` gives 97 authored
production lines added and 5 removed. The test files add 313 lines and remove 13. These counts include comments and
blank lines. They exclude plans, defect lists and generated evidence.

The L2 to L5 fixtures copy the installed lock stamps and link the tools in a temporary repository. L1 still uses the
unchanged helper. Each affected mutation list binds its fixture helper. The T010 L11-7 regression now checks a supplied
`.SHELLFLAGS`. The tsc test checks both a missing executable at preflight and one that disappears before the type check.

The same filename pattern identifies code in the own list and new files under excluded folders. The preflight and
installer share the checks for tool versions and executables. The register check reads the index against BASE. A file with
staged code and additional working changes must be staged again so the hooks test the version Git will commit.

L5 installs hooks only in a disposable clone. A bad commit and a non-fast-forward merge each fail both there and in a
linked worktree. The full tree's lint also ran in a temporary clone and its linked worktree. T018 handles activation on
tribe. The L5 sentinel confirms that replacing a stale link leaves an existing target untouched. The B5 check gave
another disposable clone a dangling link and a matching npm stamp. The installer recreated the directory from cached
packages and left the missing target absent. Lint passed with the hooks installed. Commands and output for both cases
are in `evidence/P001-A.LINT/1b-checks.txt`.

### 1b refresh of L2 to L4 (T014, D-200, Rule 20)

The original test files each ran from start to finish for every defect. After about 80 minutes the interrupted
scope run had reached 19 of 34 and escapes 15 of 23. Neither run produced a result. To limit lost work, each part now
uses the same test file with the names of the relevant cases, as 1b does for L5. Only the mutation commands filter by
name. The normal suite still runs each file in full. The 76 L1 defects and all 18 defects added in 1b keep their existing lists.

Numbers below are **one-based positions** in the corresponding list at `73ae061`. The list stem is also the suffix of
the evidence directory after `P001-A.LINT.mut-`. Every defect keeps its id, file, find, replace and covers. Each group
binds the original test file through its command, both fixture helpers and every file targeted in its original list.
This includes the shared `lint.mk` even in groups whose defects only edit other files.

| List stem | Original positions | Cases that must detect the change |
|---|---|---|
| `1a-escapes` | 1–6, 16–20 | All markers including D-numbers, ESLint ban-ts-comment, Ruff banned APIs |
| `1a-escapes-suppression` | 7, 8, 12 | Empty and populated ESLint suppression files, Ruff mixed-case noqa |
| `1a-escapes-configs` | 9–11, 13, 14 | Stray tool configs, ignore files and editor settings |
| `1a-escapes-clones` | 15, 21–23 | Clone pair reported in each of Python, TypeScript and shell |
| `1a-scope` | 1–3, 17, 18, 30, 32, 33 | PATH tools and supported make versions |
| `1a-scope-tsc` | 4–7, 23 | Missing tsc, type errors, decorators and parameter properties |
| `1a-scope-list` | 8–12 | Single file, folder and planted exclusions, literal matches, failed git listing |
| `1a-scope-overrides` | 13, 27–29 | Command line and MAKEFLAGS overrides |
| `1a-scope-shell` | 14–16, 20, 24–26, 34 | Shell extensions, shebangs and width |
| `1a-scope-types` | 19, 21, 22, 31 | JavaScript test lint, checkJs, formatting, strict mypy and explicit Any |
| `1a-skip` | 1–3, 6 | Added or moved JavaScript and permitted test files |
| `1a-skip-base` | 4, 5 | Invalid BASE and missing tribe |
| `1a-skip-types` | 7–10, 13 | Disallowed extensions and package module declarations, with and without exclusions |
| `1a-skip-generator` | 11, 12 | Root module type and generated list entries |
| `1a-skip-shebang` | 14–21 | Script types, flags, versions, empty files, marker and entire fix text |

Each L2 group that runs make also checks the empty temporary tree. The two L4 tests added in 1b remain covered by
`1b.json`. Before starting, compare all 23 + 34 + 21 defect objects by id against their original lists and check each
find occurs exactly once in its own file. In two isolated checkouts at most, run each part with
`node scripts/mutate.mjs specs/P001-A.LINT/defects/<stem>.json`, test concurrency 1. Each part starts and ends with
a clean run of its own command. Only a failed assertion counts as a catch.

After interruption, resume with a fresh checkout of the same staged changes. Keep a completed result only when its
list path and blob, command, every bound blob and exact counts still match, with zero survivors. Run incomplete or
stale parts from the beginning. Stage the lists with their generated evidence and require the gate before the fold.

The 15 groups caught all 78 affected defects. A restart interrupted two groups after 12 results had been saved.
The 12 matching results were retained. Both interrupted groups ran again from the start in fresh clones, followed by
the final group. All 23 escapes, 34 scope and 21 skip defects match the originals at `73ae061`, each exactly once.
The unchanged numbers result accounts for 76 more. The 18 new 1b cases bring the total to 172 of 172 caught across
17 lists with zero survivors. T015 through T018 still cover review, any fixes and integration.
