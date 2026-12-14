# P001-A.LINT · Review, typed and graded (Rule 72)

## T008: two Opus 5.5 reviewers, one per lens (13 Dec 2026, on d5f0d26..cdecc0a): 1 blocker, 29 majors, 15 minors

Correctness (L8C-1 to L8C-21) and evasion in normal work (L8E-1 to L8E-24), each in its own worktree at cdecc0a with the tools
linked. Both ran L1 to L4 one file at a time (green: 14, 18, 6, and 6 with 2 todo) and `make lint` on the real tree (exit 0).
Each planted its own defects alone against the four test files (17 plants: 13 lived; 7 plants: 6 lived), walked K18's escapes by
hand through `make lint` (each still fails its file), and asked D-200's question 16 (1a fixes no other pocket's file, so no
skip line was due). Their "No finding" lines stand: R1's numbers at their edges, the rules D-200 turns off, every tool's
config by path, the stray configs, the one own list, 1a.json against cdecc0a (since T010 the four lists `1a-numbers.json`, `1a-escapes.json`, `1a-scope.json` and `1a-skip.json`), and the simplify pass. Eight findings are one
defect seen by both lenses; each pair has one answer.

The head's brief for T009 (14 Dec) grades L8E-1 major, rules on every major, has the minors that are cheap and make a rule
stricter or closed fixed now, and gives the other five a follow-up line below. Each fix is test first: a red log in
`evidence/redlogs/` (P001-A.LINT.r8 to .r11, one per test file, and .r12 for L3's shell width, recorded with the fixed list
and only budget.sh's width line put back), then the code, then a defect in
`specs/P001-A.LINT/defects/1a.json` (since T010 the four lists `1a-numbers.json`, `1a-escapes.json`, `1a-scope.json` and `1a-skip.json`), run once with the rest. The commits on lint-v1 after cdecc0a: the record (`rec`), the
tests first and their red logs (`tests`), the code (`code`), and the list with its run (`list`); the hashes are in the
last section.

| Finding | Grade | Type | Answer | Commit |
|---|---|---|---|---|
| L8C-1: a failing `git ls-files` empties the own list, so every step is skipped and `make lint` passes | major | fail-open | `$(.SHELLSTATUS)` after the list: a failing git stops make with "git ls-files failed" and its fix. L3 case with `GIT_DIR` on no repository. Defect `ls-files-failure-ignored` | tests, code, list |
| L8C-2: the marker grep misses ShellCheck's multi-key directive (`source=… disable=…`) | major | escape | One answer with L8E-6: the grep finds a directive anywhere in a comment, ShellCheck's `shellcheck … disable` with keys between. L2 case and marker case. Defect `marker-shellcheck-keyed-missed` | tests, code, list |
| L8C-3: ruff format honours `# yapf: disable`, which the word list lacks | major | escape | One answer with L8E-5: `yapf: disable` and `yapf: enable` join the words. L2 case (a trailing `yapf: disable` on a wide line) and two marker cases. Defect `marker-loses-yapf` | tests, code, list |
| L8C-4: the skip selector misses `t.skip()`, `t.todo()` and a subtest's skip option; L1 asserts per file | major | escape | One answer with L8E-2. Each planted skip, todo, expectFailure and focus line is asserted with its text (`planted/fix-texts.json`). Defects `skip-context-call-missed`, `skip-subtest-option-missed` | tests, code, list |
| L8C-5: no test runs mypy, so `strict = False` passes | major | untested defence | One answer with L8E-11: L3 case, a `list` with no item type fails `make lint` with mypy's `[type-arg]`, which only strict gives. Defect `mypy-not-strict` | tests, list |
| L8C-6: the fake-PATH case holds no `.py`, so ruff and mypy from PATH pass it | major | test passes for the wrong reason | The case plants a clean `.py`, so every fake is reachable. Defects `ruff-from-path`, `mypy-from-path` | tests, list |
| L8C-7: dropping `--rcfile` or the ShellCheck step passes every test | major | untested defence | L2 case: a stray `.shellcheckrc` with `disable=all` beside a bash file only an optional check fails (SC2292). Defects `shellcheck-no-rcfile`, `shellcheck-step-dropped` | tests, list |
| L8C-8: jscpd through `make lint` has no test; without `-c` it exits 0 on any clone | major | untested defence | L2 case: a clean Python clone pair fails `make lint`, both files named. Defect `jscpd-no-config` | tests, list |
| L8C-9: dropping prettier's `--no-editorconfig` passes every test | major | untested defence | One answer with L8E-14: L2 case, a stray `[*]` `.editorconfig` at indent 4 beside a 4-space TS file. Defect `prettier-reads-editorconfig` | tests, list |
| L8C-10: dropping `%.mjs` from the TS and JS list passes every test | major | untested defence | L3 case: an own `.test.mjs` failing ESLint, tsc and prettier is named by each. Defect `mjs-not-linted` | tests, list |
| L8C-11: `"checkJs": false` passes every test | major | untested defence | One answer with L8E-13: the same L3 case asserts tsc's TS2322 on a JSDoc type in the `.test.mjs`. Defect `tsc-no-checkjs` | tests, list |
| L8C-12: the grep is case-sensitive; only `--ignore-noqa`, which no test pins, stops `# NoQA` | major | escape held by one flag | One answer with L8E-12: `grep -i`, two marker cases (`NoQA`, `flake8: noqa`), and an L2 case asserting ruff's own unused-import line under a mixed-case noqa. Defects `marker-case-sensitive`, `marker-word-first`, `ruff-no-ignore-noqa` | tests, code, list |
| L8C-13: L1 asserts only the skip and focus texts | major | untested fix texts | Every custom message is asserted per planted line from `planted/fix-texts.json`: skip, focus, stub, unknown return, flag pair, abstract class, both catch texts, the JSDoc cast, the cross-app import, the four scale texts and no-await-in-loop's; the zone text in the boundary case. Defect `stub-fix-text-changed` | tests, list |
| L8C-14: D-194's scale rules have no planted case | major | untested rules | One answer with L8E-15: `planted/probes/bnd/apps/api/src/scale/`, one file per rule (a `*Sync` call by member and by name, an aliased `*Sync` import, module-level `let` and `var`, a module-level `new Map`, an await in a loop) and one with the allowed forms. Defects `no-await-in-loop-off`, `module-let-ban-dropped` | tests, list |
| L8C-15: mawk's `length` counts bytes, so a 100-column shell line with an em dash fails | minor | false failure (closed) | Follow-up 1 | follow-up |
| L8C-16: `ignoreTypeImports` is looser than max-dependencies' default | minor | looser than the default | Dropped. The lab's `i-max-dependencies-types-ok.ts` becomes the bad case `i-max-dependencies-types.ts` (10 imports, 2 of them types). Defect `max-dependencies-ignores-types` | tests, code, list |
| L8C-17: cognitive-complexity's accepted gap is wrong: a case reaches 15 inside complexity 8 and depth 3 | minor | wrong accepted gap | One answer with L8E-19: `planted/ts/s-cognitive-complexity-19.ts` (cognitive 19, complexity 7, depth 3, clean under the shipped config) is planted with nothing expected, so L1's dropped-rule check fails the rule coming back. Defect `cognitive-complexity-on` | tests, list |
| L8C-18: two own Python files with one basename stop mypy ("Duplicate module named") | minor | closed but blind | Follow-up 2 | follow-up |
| L8C-19: `gitignore` and `noSymlinks` are not jscpd 5.4.3 keys | minor | dead config | Both lines deleted (no verdict reads them) | code |
| L8C-20: a BASE git cannot resolve falls back to HEAD and turns the new-JS rule off | minor | fail-open | BASE defaults to `git merge-base HEAD tribe` with no fallback; the recipe fails when `git rev-parse --verify` cannot resolve it, naming BASE and its fix. L4 case (a typo, and no tribe branch). Defects `base-not-verified`, `base-falls-back-to-head` | tests, code, list |
| L8C-21: skip.sh's folder rule gives `plan/` a folder line beyond choice 7's folders | minor | spec versus choice | As ruled: `plan/` is read like the four folders, so skip.sh writes the file line `plan/tools/builders-plan.py` with its owner in place of the folder line; skip.sh's rule gives `none`, as no commit touching it at the base names a pocket or phase (D-226's do). L4's skip.sh case gains a failing file under `plan/`. Defect `skip-plan-folder-line` | tests, code, list |
| L8E-1: under nodenext, the workspaces' `package.json` files without `"type"` make every clean `.ts` below them fail TS1287, and `.mts`, which choice 6 forbids, passes | blocker, graded major by the head | rule fails clean code | An own `package.json` without `"type": "module"` fails `make lint`, named, with its fix; the seven workspace files get skip lines (skip.sh now writes them), and the 47 first-build `.ts` files keep theirs until P002 deletes them (P002-A.A's A2-9). `.mts` and the other types fail by L8E-7's answer. L4 cases. Defects `package-type-unchecked`, `package-type-passes`, `skip-package-json-unlisted`, `banned-mts-allowed` | tests, code, list |
| L8E-2: `t.skip()` and an options object held in a variable pass; LINT's own two todo tests use the second | major | escape | The skip selector adds a `.skip`, `.todo` or `.expectFailure` call inside a test's callback, a subtest's options, and, in a file that imports `node:test`, an object held in a variable with a `skip`, `todo` or `expectFailure` key. `planted/agent/ts/t51b-skipforms.bad.test.ts` plants each form. skip.test.mjs's two todo tests leave; their names are T012's (`tasks.md`). Defects `skip-held-options-missed` and L8C-4's | tests, code, list |
| L8E-3: the stub ban misses `Error(...)` without `new` and a template string | major | escape | Both forms join the selector; `t37b-stubforms.bad.ts`. Defects `stub-call-missed`, `stub-template-missed` | tests, code, list |
| L8E-4: `catch { return []; }` and `.catch(() => "")` pass | major | escape | An empty array, string or object return in a catch, and a `.catch` arrow whose body is a literal, fail with the empty-return text; `t16b-catchempty.bad.ts`. Defects `catch-empty-literal-missed`, `catch-arrow-literal-missed` | tests, code, list |
| L8E-5: ruff format honours a trailing `# yapf: disable` | major | escape | L8C-3's answer | tests, code, list |
| L8E-6: ShellCheck's multi-key directive passes the grep | major | escape | L8C-2's answer | tests, code, list |
| L8E-7: `.bash`, an extensionless shell script, `.pyi` and `.tsx` get no linter | major | scope gap | As ruled: an own `.bash` file, or one with no extension and a sh or bash shebang, is linted as shell (ShellCheck, shfmt, the width); an own `.mts`, `.cts`, `.cjs`, `.tsx`, `.jsx` or `.pyi` fails as a type choice 6 does not allow, unless a skip line covers it. L3 and L4 cases. Defects `shell-shebang-not-listed`, `bash-not-listed`, `shell-width-skips-bash`, `banned-type-passes` | tests, code, list |
| L8E-8: `@typing.no_type_check` turns mypy off and `typing.cast` is unbanned | major | escape | Ruff's banned-api (TID251) bans both, each with its fix text. L2 case. Defect `banned-api-dropped` | tests, code, list |
| L8E-9: the JSDoc cast rule misses the described and multi-line forms | major | escape | The rule finds `@type {…}` anywhere in a JSDoc block followed by `(`; `l-no-jsdoc-cast-forms.mjs`. Defect `jsdoc-cast-one-line-only` | tests, code, list |
| L8E-10: a `.mjs` moved into own code counts as a rename, not as added | major | escape | `--no-renames` on the added-JS list. L4 case (`git mv` from a folder line into `scripts/`). Defect `added-js-renames` | tests, code, list |
| L8E-11: no test reads mypy | major | untested defence | L8C-5's answer | tests, list |
| L8E-12: the grep is case-sensitive and wants the word first; `--ignore-noqa` is unpinned | major | escape held by one flag | L8C-12's answer; "anywhere in a comment" is L8C-2's | tests, code, list |
| L8E-13: `"checkJs": false` passes | major | untested defence | L8C-11's answer | tests, list |
| L8E-14: dropping `--no-editorconfig` passes | major | untested defence | L8C-9's answer | tests, list |
| L8E-15: the scale rules have no planted case | major | untested rules | L8C-14's answer | tests, list |
| L8E-16: no planted case holds expectFailure | major | untested defence | `t51b-skipforms.bad.test.ts` plants the option and the method form, each line asserted. Defect `skip-loses-expectfailure` | tests, list |
| L8E-17: `{ allowNumber: true }` replaces the preset's options, so nullish, boolean, any and RegExp pass in a template | minor | looser than the preset | The preset's six options, all false but `allowNumber`. `t-restrict-template-expressions-nullish.ts` plants a `string \| undefined` and a boolean. Defect `template-options-replaced` | tests, code, list |
| L8E-18: `skipBlankLines` and `skipComments` are unpinned | minor | unpinned setting | Follow-up 3 | follow-up |
| L8E-19: the cognitive-complexity gap gives the wrong reason | minor | wrong accepted gap | L8C-17's answer | tests, list |
| L8E-20: type predicates that check less than they claim, and trivial wrappers | minor | review item | Follow-up 4 (the new `fixTexts` reader checks each field) | follow-up |
| L8E-21: `make lint OWN=` and `MAKEFLAGS=OWN=` pass a failing file | minor | deliberate-only | `override` on `L`, `BIN`, `VENV`, `OWN` and every list made from it; only BASE is settable. L3 case (`OWN=`, `OWN_TS_JS=`, `MAKEFLAGS=OWN=`). Defect `own-list-overridable` | tests, code, list |
| L8E-22: an aliased `*Sync` import passes | minor | deliberate-only | An import specifier ending in `Sync` fails in apps/api/src; `scale/sync-import.ts`. Defect `sync-import-missed` | tests, code, list |
| L8E-23: any `*.config.*` file keeps a default export | minor | deliberate-only | The block names `scripts/lint/eslint.config.mjs` and `scripts/lint/agent-format.ts`. The lab's `i-allowed.config.ts` becomes the bad case `i-named.config.ts`. Defect `config-pattern-exempt` | tests, code, list |
| L8E-24: jscpd misses a copied function with its names changed | minor | rule gap | Follow-up 5 | follow-up |

## The head's rulings (14 Dec 2026, the brief for T009)

- **L8E-1:** major, not blocker. An own `package.json` without `"type": "module"` fails `make lint`. Files under skip.txt lines
  are not own. The 47 first-build files under `apps/` and `packages/` keep their skip lines until P002 deletes them (P002-A.A's
  ruling on A2-9).
- **File types (L8E-7, and `.mts` from L8E-1):** an own file with `.bash`, or with no extension and a sh or bash shebang, is
  linted as shell. An own file ending `.mts`, `.cts`, `.cjs`, `.tsx`, `.jsx` or `.pyi` fails as a type that choice 6 does not
  allow, unless a skip line covers it.
- **The list (L8E-10, L8C-1, L8C-20):** no-renames, so a renamed or moved `.mjs` counts as added. A failing `git ls-files` fails
  the step. A BASE that git cannot resolve fails the step; never fall back to HEAD.
- **Markers (L8E-5/L8C-3, L8E-6/L8C-2, L8E-12/L8C-12):** the grep ignores letter case; it finds a directive anywhere in a
  comment, ShellCheck's multi-key lines and `yapf: disable` included; a test pins `--ignore-noqa`.
- **Skip and todo (L8E-2/L8C-4, L8E-16):** `t.skip()`, `t.todo()`, a subtest's skip option, an options object held in a
  variable and `expectFailure` each fail, with a planted case for each. LINT's own two todo tests (`skip.test.mjs`) leave the
  code, and their names become tests-first items in 1b's tasks, T012 onward: LINT may not keep a route its own rule bans.
- **Agent rules:** L8E-3, the stub ban also catches `Error(...)` without `new` and template strings. L8E-4, the catch rule also
  fails an empty array, string or object literal, and `.catch(() => <literal>)`. L8E-8, `typing.cast` and
  `typing.no_type_check` are banned through Ruff's banned-api. L8E-9, the JSDoc cast rule catches the described and
  multi-line forms.
- **Untested defences, one planted case or test each, which fails with the defence removed:** mypy strict (L8E-11/L8C-5),
  `checkJs` (L8E-13/L8C-11), prettier's `--no-editorconfig` (L8E-14/L8C-9), the scale rules (L8E-15/L8C-14), ShellCheck's
  `--rcfile` and its step (L8C-7), jscpd's `-c` (L8C-8), the fake-PATH case with a `.py` file (L8C-6), `.mjs` in the ESLint,
  tsc and prettier lists (L8C-10), and the fix texts (L8C-13).
- **Minors fixed now, each cheap and making a rule stricter or closed:** L8C-17/L8E-19, cognitive-complexity back on at its
  default, with the reviewer's case; L8E-17, the preset's options with `allowNumber`; L8C-16, no `ignoreTypeImports`; L8E-21,
  `override` on the own-list variables; L8E-22, `*Sync` import specifiers banned too; L8E-23, the one config file named;
  L8C-19, the two keys jscpd does not read dropped; L8C-21, a file line for `plan/tools/builders-plan.py` with its owner in
  place of the `plan/` folder line.
- **Minors to follow-ups:** L8C-15, L8C-18, L8E-18 (until D-200's "formatted lines" is read), L8E-20 (review-only), L8E-24
  (measure the noise first).
- Each fix gets a defect in `specs/P001-A.LINT/defects/1a.json` (since T010 the four lists `1a-numbers.json`, `1a-escapes.json`, `1a-scope.json` and `1a-skip.json`; K4: the list and its evidence in one commit), then one full
  run with 0 survivors; each change gets a line in `specs/P001-A.LINT/plan.md` under "1a fix pass (T009)".

## Follow-ups

1. **L8C-15, mawk counts bytes.** budget.sh's shell width uses awk's `length`, which mawk 1.3.4 counts in bytes: a 100-column
   line with one em dash measures 102 and fails (closed). Count characters under an explicit UTF-8 locale, with a planted case.
2. **L8C-18, duplicate basenames.** mypy maps loose scripts to modules by basename, so two own Python files with one name stop
   it with "Duplicate module named" (exit 2, closed, nothing checked). Today's own Python files have distinct names;
   `explicit_package_bases` or one mypy run per file, when a second same-named file appears.
3. **L8E-18, `skipBlankLines`.** max-lines-per-function and max-lines skip blank and comment lines, which ESLint's defaults
   count. Open until D-200's "formatted lines" is read: if it means code lines, a register line says so and a case with blank
   and comment lines pins it; if not, both options go.
4. **L8E-20, type predicates.** `isList` (lint-run.mjs) and `isExpected` check less than their predicate claims. A review
   question, not a lint rule.
5. **L8E-24, jscpd `--ignore-identifiers`.** jscpd in mild mode misses a copied function with its names changed. Measure the
   noise of `--ignore-identifiers` on own code at the base first; a register line changes choice 12's flags.

## Points the rulings leave open (found while applying them)

1. **The owner of `plan/tools/builders-plan.py`.** skip.sh names the pocket of the last commit that touched a file at the base;
   for this file that is D-226's (no pocket, no phase), so its line reads `none`, as `scripts/test/e2e/auth.e2e.mjs`'s does.
   tribe's later commit cf26e13 names P001-A.X; the line is regenerated, not hand-kept, so it stays `none` until a base
   holds that commit.
2. **skip.sh and extensionless scripts.** lint.mk lists a file with no dot in its name and a sh or bash shebang, but skip.sh
   reads failures by its `lintable` pattern, so such a file failing at the base would get no skip line. None is tracked in
   own folders today, so no line is missing; a pocket that adds one before 1b fixes it, or lists it by hand.
3. **The run's concurrency.** 96 defects with the four files run one at a time would take about 5 hours; the list's command
   runs them with `--test-concurrency=4` (each file still runs its tests in order), and L1 to L4 pass alone and together.

## Commits (T009, on lint-v1 after cdecc0a)

- `rec`: 49408b5, this file with the head's rulings.
- `tests`: f162a43 (L1 to L4 with their fixtures, red logs r8 to r11) and 1de3b0d (L3's shell width, red log r12).
- `code`: cd59218.
- `list`: the commit that adds this section: 1a.json's 46 new defects (since T010 in the four lists `1a-numbers.json`, `1a-escapes.json`, `1a-scope.json` and `1a-skip.json`) with
  the run's evidence in `evidence/P001-A.LINT.mut-1a/`, deleted at T010 (96 planted, 96 caught, 0 survived, no timeout; about 3 hours), plan.md's "1a fix pass
  (T009)", and T008 and T009 ticked.

## T010: the fix check (two new Opus 5.5 reviewers) and the head's rulings (14 Dec 2026, on cdecc0a..74f3da8): 0 blockers, 13 majors, 7 minors

Correctness (L10C-1 to L10C-9) and evasion in normal work (L10E-1 to L10E-11), each in its own worktree at 74f3da8 with the
tools linked. Both ran L1 to L4 one file at a time (green: 14, 25, 11, 10) and `make lint` on the real tree (exit 0), checked
every T008 finding against its answer (each closed, partly closed or a follow-up as ruled), and planted their own defects (six
plants: 1 caught, 5 lived; seven plants: 2 caught, 5 lived). Their "No finding" lines stand: the 46 T009 defects each find
once, the run's 16 blobs equal 74f3da8's, red logs r8 to r12 each fail on their own assertion, BASE and ls-files fail closed,
concurrency 4 cannot make a defect read as caught for the wrong reason, and open point 1 is no lint gap. Four findings are one
defect seen by both lenses; each pair has one answer. The commits on lint-v1 after 615a800: this record (`rec`), the tests
first and their red logs (`tests`), the code (`code`), the four lists and the doc edits (`lists`), and the run (`run`).

| Finding | Grade | Type | Answer | Commit |
|---|---|---|---|---|
| L10C-1: the `.catch` arrow's literal boundary is pinned only for `""`; narrowing it passes every file | major | unpinned rule | One answer with L10E-9: t16b plants `.catch(() => false)`, `() => 0`, `() => []`, `() => ({})` and `() => undefined`, each line asserted with its text | tests, lists |
| L10C-2: jscpd's TS, JS and shell input is unpinned through `make lint` since T009 split `$(OWN)` | major | untested defence | One answer with L10E-6: L2's jscpd case adds a TS pair and a `.sh` pair, each file named | tests, lists |
| L10C-3: a sh or bash shebang with flags is unpinned | major | untested defence | One answer with L10E-7: L3's shell case adds `#!/bin/bash -e`, `#! /bin/sh -eu` and `#!/usr/bin/env -S bash -e` scripts | tests, lists |
| L10C-4: `t.skip()` in a callback is pinned only with arrow callbacks | major | unpinned rule | One answer with L10E-8: t51b plants `test("x", async function (t) { t.skip(); })` | tests, lists |
| L10E-1: options held as `as const`, `satisfies`, a table row, and a helper's `t.skip()` pass | major | escape | Ruling 2: in a test file the options argument is an object literal written in place, and any call of a member named skip or todo fails wherever it sits | tests, code, lists |
| L10E-2: the stub ban misses "not yet implemented", `TypeError` and "unimplemented" | major | escape | Ruling 3: `/not (yet )?implemented\|unimplemented/i` under any callee whose name ends in `Error`; t37b plants each | tests, code, lists |
| L10E-3: `.catch((e) => { log(e); return []; })` and `.then(undefined, () => "")` pass | major | escape | Ruling 4: a `.catch` callback, and `.then`'s second argument, fail when their block's last statement returns a literal or an empty value; t16b plants both | tests, code, lists |
| L10E-4: an extensionless python3 or node script, or a `.zsh` file, is in no list and the marker grep skips it | major | scope gap | Ruling 5: a shebang file must be a type a linter reads; any other fails with its fix text, and the grep reads every own shebang file. L4 case | tests, code, lists |
| L10E-5: `hop: Any = raw; out: int = hop` is a cast mypy --strict passes | major | escape | Ruling 6: `disallow_any_explicit = True`, with an L3 case | tests, code, lists |
| L10E-6: jscpd's own TS and JS list is unpinned through `make lint` | major | untested defence | L10C-2's answer | tests, lists |
| L10E-7: a shebang with flags is unpinned | major | untested defence | L10C-3's answer | tests, lists |
| L10E-8: a `function` callback's `t.skip()` is unpinned | major | unpinned rule | L10C-4's answer | tests, lists |
| L10E-9: `.catch(() => [])`, `() => ({})` and `() => undefined` are unpinned | major | unpinned rule | L10C-1's answer | tests, lists |
| L10C-5: no case holds `"type": "commonjs"` | minor | unpinned rule | Ruling 8: L4's package.json case adds one, failing with the same fix text | tests, lists |
| L10C-6: a CRLF shebang (`#!/bin/bash\r`) leaves the script in no list | minor | scope gap | Ruling 8: the shebang line loses its `\r` before the test; L3 case | tests, code, lists |
| L10C-7: on make older than 4.2 every run stops with "git ls-files failed", the wrong cause | minor | wrong message | Ruling 8: a guard on `MAKE_VERSION` stops with "GNU make 4.2 or newer is needed"; L3 case | tests, code, lists |
| L10C-8: banned-mts-allowed's covers says the `.mts` passes; it goes to the shell tools | minor | wrong record | Ruling 8: the covers text reads as the reviewer wrote it | lists |
| L10C-9: skip.sh cannot name a failing extensionless shell script (open point 2) | minor | fails closed | Ruling 8: a follow-up for 1b | follow-up |
| L10E-10: node:test's own `skip`, `todo`, `only` and `expectFailure` exports, and a namespace import, pass | minor | deliberate-only | Ruling 2: `no-restricted-imports` with importNames bans the four, and a namespace import of node:test fails | tests, code, lists |
| L10E-11: `override` is pinned only for OWN and OWN_TS_JS; `make lint SHELL=/bin/true` passes | minor | deliberate-only | Ruling 7: `override` on OWN_PY, OWN_SH and SHELL, with L3 cases for `OWN_PY=`, `OWN_SH=` and `SHELL=/bin/true` | tests, code, lists |

## The head's rulings (14 Dec 2026, the brief for the T010 fix round)

- **Pins (L10C-1 = L10E-9, L10C-2 = L10E-6, L10C-3 = L10E-7, L10C-4 = L10E-8):** t16b gets `.catch(() => false)`, `() => 0`,
  `() => []`, `() => ({})` and `() => undefined`; L2's jscpd case adds a TS pair and a `.sh` pair, each file named; L3's shell
  case adds `#!/bin/bash -e`, `#! /bin/sh -eu` and `#!/usr/bin/env -S bash -e` scripts; t51b adds
  `test("x", async function (t) { t.skip(); })`. Each reviewer plant that lived becomes a defect in its file's list.
- **Skip and todo, one simpler rule (L10E-1, L10E-10):** in a test file, the options argument of test, it, describe and suite
  is an object literal written in place (an identifier, member, call, `as const` or `satisfies` there fails), and any call of
  a member named skip or todo fails wherever it sits (a helper's `t.skip()`, `describe.skip`, `it.todo`). It replaces the
  held-options forms. The fix texts name the fix: write the options in place without skip or todo; make the test pass or
  delete it, as D-200 choice 17 says. Importing `skip`, `todo`, `only` or `expectFailure` from node:test fails
  (`no-restricted-imports` importNames), and so does a namespace import of node:test in a test file.
- **Stubs (L10E-2):** the ban reads `/not (yet )?implemented|unimplemented/i`, under any callee whose name ends in `Error`.
- **Catch (L10E-3):** a `.catch` callback, and the second argument of `.then`, fail when their block's last statement returns
  a literal or an empty value, as the catch-clause rule does for `catch (e) { ...; return []; }`.
- **Shebangs (L10E-4):** a file whose first line is a shebang must be a type a linter reads: sh or bash (no extension, `.sh`,
  `.bash`), `.py` with python, `.ts` with node. Any other shebang file fails with a fix text (an extensionless python3 or node
  script: give it `.py` or `.ts`; a `.zsh` or other shell: write it for bash). The marker grep reads every own file that has a
  shebang, whatever its name.
- **Any (L10E-5):** `disallow_any_explicit = True` in `scripts/lint/mypy.ini`, with an L3 case.
- **Override (L10E-11):** `override` on OWN_PY, OWN_SH and SHELL, with L3 cases for `make lint OWN_PY=` and
  `make lint SHELL=/bin/true`, each failing on a failing probe.
- **Minors fixed now, each with its case:** L10C-5 (`"type": "commonjs"` fails with the same fix text), L10C-6 (a CRLF shebang
  still lists the script), L10C-7 (make older than 4.2 stops with "GNU make 4.2 or newer is needed"), L10C-8 (the covers
  text). L10C-9 (open point 2) is a follow-up for 1b: it fails closed. Open point 1 is closed: nothing reads the owner.
- **R-f, the evasion bar from here on:** after this round, a new spelling of a family already pinned (skip, todo, stub, empty
  catch, cast, marker, shebang) is a minor and a 1b follow-up, unless it is a common normal-work form shown by an example in
  this repo or in a mainstream library's documentation. The Opus review on every pocket is the backstop for deliberate
  evasion (D-226).
- **Rule 20, the run's method:** `specs/P001-A.LINT/defects/1a.json` splits into four lists by the test file that catches each
  defect, `1a-numbers.json`, `1a-escapes.json`, `1a-scope.json` and `1a-skip.json` (ids `P001-A.LINT.mut-1a-numbers` and so
  on), each with a command that runs only its file, `--test-concurrency=1`, and the binds it needs; a new defect goes in the
  list of the file that catches it. 1a.json and `evidence/P001-A.LINT.mut-1a/` are deleted, and every reference names the
  four lists.

## Follow-ups (T010)

6. **L10C-9, skip.sh and extensionless scripts (open point 2 of T009).** skip.sh's `lintable` cannot name a failing
   extensionless shell script, so skip.sh stops with "still fails after round N" (closed). It takes lint.mk's own list (a
   target that prints OWN) in place of its own pattern, in 1b.
7. **L11-7, `.SHELLFLAGS` from the command line (round 3).** `make lint '.SHELLFLAGS=-c true'` exits 0: with `override
   SHELL`, every `$(shell)` then returns empty with status 0 and the recipe exits 0. The head ruled it a caller's opt-out,
   like `make -i lint` (the narrow check's ruling (d)); in 1b, `override .SHELLFLAGS := -c` and a `.SHELLFLAGS=` row in L3's
   override case.
8. **L11-9, skip destructured from test (round 3).** In a test file `const { skip: later } = test; void later("x", fn);`
   passes (R-f: a new spelling of skip). In 1b, a skip, todo, only or expectFailure key in an object pattern destructured
   from test, it, describe or suite fails in a test file.

## Commits (T010, on lint-v1 after 615a800)

- `rec`: 8880b3f, the T010 section and the head's rulings.
- `tests`: 5ccd11e (L1 to L4, red logs r14 to r17) and 3dd2e8e (L3's override case reads Ruff's rule by code or name, red
  log r18).
- `code`: 491c9e3.
- `lists`: 6cb6959 (1a.json split into `1a-numbers.json`, `1a-escapes.json`, `1a-scope.json` and `1a-skip.json`, 29 new
  defects, the doc edits) and a38fd37 (`no-inline-config-dropped` moves from escapes to numbers after the run read it as
  survived).
- `run`: the commit that adds this section: the four lists' evidence in `evidence/P001-A.LINT.mut-1a-numbers/` (55
  planted, 55 caught), `-1a-escapes/` (23, 23), `-1a-scope/` (31, 31) and `-1a-skip/` (17, 17), 0 survived, no timeout,
  and plan.md's "1a fix round (T010)". T010 stays unticked in tasks.md until the head's narrow check.

## T010 round 3: the narrow check (one new Opus 5.5 reviewer) and the head's rulings (14 Dec 2026, on 615a800..f35fbf2): 0 blockers, 5 majors, 4 minors

One new reviewer, both lenses, in its own detached worktree at f35fbf2 with the tools linked. Baselines one file at a time
(L1 14 of 14, L3 13 of 13, L4 11 of 11); ESLint probes on untracked files with a generated project, as lint.mk makes it. Of
the ten rulings of the T010 fix round, eight are closed; ruling 2 is partly closed (L11-1, L11-2), and ruling 3's new spellings
are L11-6. All 126 old and new defects find once, each list's evidence matches its list, and the gate, both summaries
checks and the secret scan are clean at f35fbf2. Twelve plants on the new code, each alone (P1 to P12), all lived: P1, P4 and
P6 open a pass, P11 changes a fix text, the rest fail closed. The commits on lint-v1 after f35fbf2: this record (`rec`), the
tests first and their red logs (`tests`), the code (`code`), the lists and the doc edits (`lists`), and the run (`run`).

| Finding | Grade | Type | Answer | Commit |
|---|---|---|---|---|
| L11-1: in a test file, options held in a variable and written first (`test(o, fn)`, `describe(o, fn)`, `t.test(o, fn)`), spread into the inline object (`{ ...o }`) or followed by a 4th argument pass; 615a800 failed each at the declaration | major | regression | Ruling 1: 615a800's declaration selector comes back beside T010's call-side rules; a spread in inline options and a call with more than 3 arguments fail; the table-driven first argument still passes | tests, code, lists |
| L11-2: the ruled member and call option forms and the `only` and `expectFailure` imports have no case (P1, P4 lived); t51b:26's "member" is a `??` | major | unpinned rule | Ruling 2: t51b plants `CASES.slow` and `options()` and line 26 reads "logical"; t51c imports `only` and `expectFailure` | tests, lists |
| L11-3: the pass side of "in a test file", "the last statement" and `.then`'s second argument is unpinned (P2, P3, P5 lived) | major | unpinned rule | Ruling 3: `.skip()` and `.todo()` member calls in a non-test `.ok` file; the narrowing `.catch` and `p.then(() => [])` in a t16b `.ok` file | tests, lists |
| L11-4: lint.mk's version guard, dotted folders, shebang flags and versions, the first-line reset and the shebang fix text are pinned on one side (P7 to P12 lived) | major | unpinned rule | Ruling 4: L3 rows for make 4.1, 4.1.x and 4.2 and a `.githooks/pre-commit` script; L4 passes `-S node --experimental-strip-types` on a `.ts`, `python3.13` and `python3 -u` on a `.py` and an empty file after a shebang file, and holds the whole fix text | tests, lists |
| L11-5: `/Error$/` is pinned only by `TypeError` (P6 lived) | major | unpinned rule | Ruling 5: t37b plants `RangeError` and a local `NotImplementedError`, each with "not implemented" | tests, lists |
| L11-6: `throw new NotImplementedException()` (NestJS's 501) and a message-less `NotImplementedError()` pass | minor | escape (normal work) | Ruling 6: a thrown callee named `/NotImplemented\|Unimplemented/i` fails with or without a message, and a callee ending in `Exception` reads the message as one ending in `Error` does; `BadRequestException("bad input")` passes | tests, code, lists |
| L11-7: `make lint '.SHELLFLAGS=-c true'` exits 0 | minor | deliberate-only | Follow-up 7: a caller's opt-out, like `make -i lint` | follow-up |
| L11-8: `.catch(() => -1)`, `.then(f, () => -1)` and `.catch(() => void 0)` pass | minor | escape (normal work) | Ruling 7: a negative number literal and any `void` expression are empty values in the `.catch` and `.then` rule; `.catch((e) => handle(e))` passes | tests, code, lists |
| L11-9: `const { skip: later } = test; void later("x", fn);` passes | minor | deliberate-only | Follow-up 8 | follow-up |

## The head's rulings (14 Dec 2026, the brief for fix round 3)

1. **L11-1 (major, a regression from 615a800):** 615a800's declaration-side selector comes back next to T010's call-side
   rules, so the union fails everything either version failed: options held in a variable written first (`test(o, fn)`,
   `describe(o, fn)`, `t.test(o, fn)`), a spread in an inline options object (`{ ...o }`), and a 4th argument (any test, it,
   describe, suite or `t.test` call with more than 3 arguments fails). Pass side, pinned: table-driven
   `test(c.name, () => {})` and `for (const name of names) test(name, () => {})` keep passing.
2. **L11-2:** planted cases for the ruled member and call forms (`test("x", cfg.slow, fn)`, `test("x", opts(), fn)`), t51b:26's
   mislabelled "member" case fixed, and cases for the `only` and `expectFailure` imports.
3. **L11-3:** pass-side cases: `.skip()` and `.todo()` member calls in a non-test file pass;
   `.catch((e) => { if (gone(e)) return null; throw e; })` passes; `p.then(() => [])` (the success callback) passes.
4. **L11-4:** both sides of each lint.mk boundary: make 4.1 and 4.1.x hit the guard's message, 4.2 does not; an sh script in a
   dotted folder (`.githooks/pre-commit` style) passes; `#!/usr/bin/env -S node --experimental-strip-types` on a `.ts`
   passes; `#!/usr/bin/env python3.13` and `python3 -u` on a `.py` pass; an empty file after a shebang file does not inherit
   its shebang; the shebang message carries its whole fix text.
5. **L11-5:** `throw new RangeError("not implemented")` and a local `NotImplementedError("not implemented")` fail.
6. **L11-6 (normal work: apps/api is NestJS):** a stub fails when the thrown callee's name matches
   `/NotImplemented|Unimplemented/i`, with or without a message (`NotImplementedException()`, `NotImplementedError()`); a
   callee ending in `Exception` gets the same message regex as one ending in `Error`. Pass side:
   `throw new BadRequestException("bad input")` passes.
7. **L11-8 (normal work: `-1` is a common sentinel):** in L10E-3's `.catch` and `.then` rule, a negative number literal and
   any `void` expression count as empty values. Pass side: `.catch((e) => handle(e))` passes.
8. **L11-7 and L11-9:** 1b follow-ups 7 and 8 (L11-7 a caller's opt-out, like the narrow check's ruling (d) on `make -i lint`).
9. **R-g (rule 20: change the method):** every rule this round adds or changes ships with a pass-side and a fail-side case,
   and its list plants a defect against each side. Each of P1 to P12 becomes a defect in the list of the test file that
   catches it.
10. **The run:** after the last code commit, only the lists the gate calls stale run again, each at `--test-concurrency=1`,
    two at a time in their own detached worktrees; every list reads N planted, N caught, 0 survived. A survivor: fix the case
    or the list's file mapping, then run only that list again.
11. **The closure bar:** after this round the fix check is closure only: a new reviewer re-applies P1 to P12 and checks each
    L11 ruling against the diff and the run; it plants nothing else.

## Points found while applying the round 3 rulings

1. **P3 changes nothing a pass case can hold.** The callback rule reads a return written directly in the callback's block
   (`${CALLBACK} > BlockStatement > ReturnStatement`); the ruled `.catch((e) => { if (gone(e)) return null; throw e; })`
   keeps its return under an `if`, so it passes with `:last-child` and without it (measured with P3 applied: exit 0). A
   return written directly in the block and not last is followed only by code that never runs (ESLint's no-unreachable) or
   by declarations (`return null; function f() {}`), and it always swallows the failure, so `:last-child` only let that
   pass. The code drops it (P3 is the code now); the defect
   `catch-return-last-only` puts it back and t16b:55 catches it, and `catch-return-any-depth` (a return read at any depth)
   is the plant the ruled `.ok` case catches.
2. **The declaration selector's scope.** As at 615a800, it reads `VariableDeclarator > ObjectExpression` directly: a key one
   level deeper (`const ROWS = [{ skip: true }]`) is not read at the declaration, and t51b:16 fails it at the call instead.
   615a800's callback form (`${TEST_CALL} > :function CallExpression[...]`, in any file) stays out, as T010 ruled; in a test
   file `SKIP_CALL` covers it.

## Commits (T010 round 3, on lint-v1 after f35fbf2)

- `rec`: 336adce, the round 3 section, the head's rulings, and follow-ups 7 and 8.
- `tests`: 2b2ab5c (L1, L3 and L4, red logs r19 to r22).
- `code`: 5402bb3.
- `lists`: e1f7ac9 (28 defects, seven finds moved to the new code, plan.md's "1a fix round 3 (T010)", the points found
  while applying the rulings).
- `run`: the commit that adds this section: the four lists' evidence in `evidence/P001-A.LINT.mut-1a-numbers/` (76
  planted, 76 caught), `-1a-escapes/` (23, 23), `-1a-scope/` (34, 34) and `-1a-skip/` (21, 21), 0 survived, no timeout
  (38.3, 43.3, 50.0 and 25.2 min). T010 stays unticked in tasks.md for the head.

## T010 closure check (one new Opus 5.5 reviewer, closure only, on f35fbf2..a7c79b9) and the head's decisions (14 Dec 2026)

Result: 0 blockers, 0 open. Rulings 1 to 9 of round 3 are closed, each changed rule with a pass case, a fail case and a
defect on each side; P1 to P12 are each the same change at the same place, in the list of the test file that catches it,
and caught (numbers 76 of 76, escapes 23 of 23, scope 34 of 34, skip 21 of 21; the evidence's blobs match a7c79b9); the
gate, both checks of `scripts/summaries.mjs` and the secret scan pass at a7c79b9.

The head's decisions on the points found while applying round 3:
1. Point 1 confirmed: dropping `:last-child` is stricter. Any literal or empty return written directly in a `.catch` callback's
   block, or in `.then`'s second callback, fails; a return nested under an `if` passes. T010's "last statement" reads "a
   statement written directly in the callback's block".
2. Point 2: 615a800's callback form stays out. A `.skip()` in a helper module that does not import node:test is follow-up 9
   (R-f; failing it in any file would contradict L11-3's pass side).
3. Re-doing the tests commit before anything was pushed: accepted.

## Follow-ups (T010 closure)

9. **A `.skip()` in a helper module.** A helper that does not import node:test and calls `t.skip()` on the context it is
   given passes. For 1b: a runtime count of skipped tests, or a rule on helpers that take the test context.
10. **The bare `return;` branch has no planted case.** The `.catch` and `.then` rule's bare `return;` branch
    (`scripts/lint/eslint.config.mjs`, the callback rule) has no case and no defect (the narrow check's ruling (c)). For 1b: a
    case and a defect.
11. **The numbers list's evidence does not record its planted `agent/ts` files.** A later edit to one would not make the gate
    call the list stale; it is correct at a7c79b9. For 1b: bind those files in the list.

## T011 (the fold)

Tribe merged into lint-v1 at 75a94cb (clean). The fold's texts at 0ad80b9: D-200 amended, HANDOFF's `make lint-tools` line,
LINT's nine entries in `plan/crucial-paths.txt`, tasks.md:19's `.githooks/` in backticks, and the CRUCIAL card. `make lint`
on the merged tree exits 0; the gate, both checks of `scripts/summaries.mjs` and the secret scan pass.
