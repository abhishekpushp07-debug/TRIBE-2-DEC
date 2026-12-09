# D-NEW-LINT lab evidence: each measured claim and the lines that back it

Each output's line 1 names its script's commit (1395554, the scripts' commit; `git show 1395554:<path>` restores it) and path; each command follows after `$ `. `<scratch>` is the session's scratch folder, `<repo>` the tribe clone, `<tmp>` a script's `mktemp -d` folder, `<start>` the folder the session started in. The base is 502ef28's 7 own JS files plus S4's 2 at d4ed0ff; the measured commits, which run/own.sh pins, are tribe bab9f46, A v4 af68284, I v3 f75ebc2, PROG v4 f9d6da7 and S4 d4ed0ff (own.txt:5-23). Claims are the entry's evidence lines as proposed for commit.

## Planted set
- The draft's rules catch 119 of 119 planted cases: planted.txt:9-16; 3 are for dropped rules: evidence/P001-A.LINT/lab/tools/expected.json:46-48, :386-388, :668-670 at 1395554.
- 51 of 54 agent-pattern files: planted.txt:18-37; tsc flags t44, one of the misses: planted.txt:32-35, :56-60.
- No bad file caught only by a dropped rule: planted.txt:39-54. 58 of the 80 hand-configured entries fire on no own line: own.txt:53-105.
- max-statements flags t05-fnlen.ok.ts: planted.txt:30.

## Base
- 64 commits from 502ef28 to bab9f46; be7e996 replaces platform-facts.mjs: repo.txt:5-11. It held 305 of 1,050 problems: own.txt:53-72.
- 22 lintable files at bab9f46 on neither list, 18 under evidence/: repo.txt:13-38; evidence/ holds 34 code files: repo.txt:40-42.
- 10 of 10 own JS files at the measured commits fail `prettier --check`: own.txt:189-203.
- 874 skip lines become 10 folder lines and 101 file lines: repo.txt:44-61; 550 of them sit under the four folders Step 4 moves: repo.txt:48, 52, 55, 58 (bab9f46 has 550 lintable files there: repo.txt:63-65); the move goes under legacy/: CLAUDE.md:479 (inferred).

## Counting
- complexity 'modified' 8 passes the 10-case switch: probes.txt:5-14 (evidence/P001-A.LINT/lab/probes/ts8/t.ts lines 2-14 at 1395554).
- C901 scores 1 plus each case but `case _`; 7 cases pass at 8, 8 fail: probes.txt:16-27. mypy flags the missing variant: probes.txt:29-36.
- The 6-variant match with assert_never under the draft's numbers, at C901 8, and at C901 8 with PLR0912 and PLR0911 off: measurements.txt:3-24.
- complexity 8 and 10 flag only verify-steps.mjs:23 (11): own.txt:130-140; cognitive complexity adds nothing: own.txt:109-134.
- PROG v4's 15 Ruff findings under either set: measurements.txt:26-51.

## Operands, parameters, length
- expression-complexity counts operators (4 operands pass at 3, 5 fail): probes.txt:5-14; PLR0916 counts operands: probes.txt:38-41.
- expression-complexity 2 adds no hit: own.txt:142-148. max-params 2 takes hits from 2 to 10: own.txt:150-175; PLR0913 from 4 to 6: own.txt:177-185.
- Formatted functions over 40, 50 and 80 lines: own.txt:205-249. 5 test files over 250 lines, no callbacks nested past 3: own.txt:251-265; the other two files in TESTS are under 250 lines: p001-android-sdk.integration.mjs has 71 (own.txt:42, :253), and p001-android-sdk.canaries.mjs has no function (own.txt:361) and two tests import it (own.txt:388-391).

## Format
- prettier at 100 takes own JS at the measured commits from 1,651 to 2,897 lines: own.txt:23-49. ruff format at 100: measurements.txt:53-58.
- shfmt 3.15.0 passes a 280-column line under max_line_length = 100: probes.txt:129-140.

## Escapes
- prettier-ignore, `fmt: off` and jscpd markers: probes.txt:45-65. `#lizard forgive`: probes.txt:67-72.
- Stray ruff.toml: probes.txt:74-83. Stray .prettierignore: probes.txt:85-94. budget.sh and D-99999: probes.txt:96-100.
- Described `@ts-expect-error`: probes.txt:102-108. eslint-suppressions.json: probes.txt:110-125.
- expectFailure reported as passed under Node v24.22.3: measurements.txt:98-111. The tsc step passes without tsc: measurements.txt:78-96. The include misses integration.mjs: own.txt:79-82.

## Gates and setup
- merge --no-ff and pre-merge-commit: measurements.txt:60-76. A linked worktree's own failing hook: probes.txt:203-207.
- Session start folder: repo.txt:84-86. .claude holds skills/ only; core.hooksPath unset: repo.txt:88-93.
- Edit hook exits 0 outside CLAUDE_PROJECT_DIR, 2 inside: probes.txt:209-214; no worktree inside the clone: repo.txt:95-98.
- Every node_modules link in tribe and its worktrees resolves to one old install: repo.txt:95-127. Tools on PATH: repo.txt:129-136.
- npx --no-install queries the registry: measurements.txt:78-96. 177 MB and 32 GB: repo.txt:138-163. 33 of 40 direct: repo.txt:165-167.

## TS
- Node 24 runs a `.ts` test with JUnit: measurements.txt:113-117; Node 22.23.5: probes.txt:142-145.
- tsc 5.9.3 needs `"type": "module"`; erasableSyntaxOnly and an enum: measurements.txt:119-132.
- The tracked `.js` files under the root package.json use ESM syntax: repo.txt:171-181; the root package.json sets no "type", so Node 24 runs them as ESM by its syntax detection. ESLint loads a `.ts` formatter and plugin: probes.txt:147-151.
- progress.py:205 and :256 at f9d6da7: repo.txt:183-188. At the base, JSDoc casts only in S4's files: own.txt:53-63.
- experimentalDecorators: apps/api/tsconfig.json:2, repo.txt:190-192. lizard and `.mts`: probes.txt:153-167.

## Boundaries, knip, jscpd, Kotlin
- Per-pair zones with and without createNodeResolver: probes.txt:169-199.
- knip at bab9f46 exits 1: own.txt:393-442; 2 unused root devDependencies: own.txt:394-396; 38 unlisted dependencies, all in db/, frontend/ and legacy/: own.txt:397-435; knip.json's entry and project unused: own.txt:436-438. Own code imports one own module: own.txt:388-391.
- jscpd at three settings: own.txt:278-347. detekt with compose-rules: detekt.txt:1-23. S314: measurements.txt:32, 46. unicorn/max-nested-calls at the measured commits: own.txt:79-99.
- The repo config under ESLint 9.39.5 and 10.16.0: own.txt:267-276. The draft's 340 authored lines: repo.txt:67-80.

## PyPI and OSV
- lizard and shellcheck-py on PyPI, OSV and lizard's LICENSE.txt: registry.txt:1-69. `lizard -m` on 11 files with the load: own.txt:349-384.
- ShellCheck 0.11.0 notes and SC2312: measurements.txt:134-156 (android-sdk.sh:27 at bab9f46).
