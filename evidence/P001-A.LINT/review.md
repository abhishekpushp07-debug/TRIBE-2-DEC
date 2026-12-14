# P001-A.LINT · Review, typed and graded (Rule 72)

## T008: two Opus 5.5 reviewers, one per lens (13 Dec 2026, on d5f0d26..cdecc0a): 1 blocker, 29 majors, 15 minors

Correctness (L8C-1 to L8C-21) and evasion in normal work (L8E-1 to L8E-24), each in its own worktree at cdecc0a with the tools
linked. Both ran L1 to L4 one file at a time (green: 14, 18, 6, and 6 with 2 todo) and `make lint` on the real tree (exit 0).
Each planted its own defects alone against the four test files (17 plants: 13 lived; 7 plants: 6 lived), walked K18's escapes by
hand through `make lint` (each still fails its file), and asked D-200's question 16 (1a fixes no other pocket's file, so no
skip line was due). Their "No finding" lines stand: R1's numbers at their edges, the rules D-200 turns off, every tool's
config by path, the stray configs, the one own list, 1a.json against cdecc0a, and the simplify pass. Eight findings are one
defect seen by both lenses; each pair has one answer.

The head's brief for T009 (14 Dec) grades L8E-1 major, rules on every major, has the minors that are cheap and make a rule
stricter or closed fixed now, and gives the other five a follow-up line below. Each fix is test first: a red log in
`evidence/redlogs/` (P001-A.LINT.r8 to .r11, one per test file, and .r12 for L3's shell width, recorded with the fixed list
and only budget.sh's width line put back), then the code, then a defect in
`specs/P001-A.LINT/defects/1a.json`, run once with the rest. The commits on lint-v1 after cdecc0a: the record (`rec`), the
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
- Each fix gets a defect in `specs/P001-A.LINT/defects/1a.json` (K4: the list and its evidence in one commit), then one full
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
- `list`: the commit that adds this section: 1a.json's 46 new defects with the run's evidence in
  `evidence/P001-A.LINT.mut-1a/` (96 planted, 96 caught, 0 survived, no timeout; about 3 hours), plan.md's "1a fix pass
  (T009)", and T008 and T009 ticked.
