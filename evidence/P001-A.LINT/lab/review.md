# made at c20701e (branch lint-lab): the independent review of 4cc0e4f, 7d99f7f and 3df4ba3, and each finding's answer, typed as D-172 and D-197 say. "proposals": the entry, the report section and the open issues the orchestrator merges, not committed here.

## Lenses

facts (a fact check of index.md, the 7 outputs and the proposals against the repository, with re-runs): pass-with-fixes (10). break it: pass-with-fixes (3). simplicity: pass-with-fixes (3).
The fix rebuilt the branch from 479408d: 1395554 (scripts and inputs), de79257 (outputs and index.md), c20701e (scripts deleted). The reviewed commits are not merged; every output now names 1395554. `#` is a finding's place in its lens, from 1.

## Findings

| lens | # | severity | type | resolution | commit |
|---|---|---|---|---|---|
| facts | 1 | major | breaks | CLAUDE.md section 9 check 6: the entry says "knip 6.53.0, given own-file entry and project patterns, still reads inherited files and exits 1 at bab9f46 (38 unlisted dependencies, all in db/, frontend/ and legacy/, and 2 unused devDependencies in the root package.json)" (proposals change 15); index.md cites own.txt:394-396, :397-435, :436-438; own.txt:386's heading no longer says "scoped"; the brief.md:437 open issue gives the same text | 1395554, de79257, proposals |
| facts | 2 | major | breaks | check 6: the entry names bab9f46, af68284, f75ebc2, f9d6da7 and d4ed0ff once as "the measured commits" in place of "the tips" (change 4); own.sh pins them, and own.txt:3 lists them for its folder tips/ (index.md:3 cites own.txt:5-23); no claim calls them branch tips. Corrected at the convergence re-review: change 4 left several counts without their set; its facts 1 answer adds the phrase to them | 1395554, de79257, proposals |
| facts | 3 | minor | breaks | check 6: "5 of the 6 test files exceed 250 lines" (change 6); canaries.mjs has no function and two tests import it (own.txt:361, :388-391) | de79257, proposals |
| facts | 4 | minor | breaks | check 6: repo.sh re-run at 1395554 (15:36 UTC): "node_modules in tribe and 16 of its 20 other worktrees resolves to one old install" (change 9; repo.txt:95-118) | de79257, proposals |
| facts | 5 | minor | breaks | CLAUDE.md section 9 labels and M15: "tsc flags one of the 3 misses; the other 2 are left to the review questions [inferred: M12]" (change 2; planted.txt:32-35, :56-60) | de79257, proposals |
| facts | 6 | minor | breaks | check 6: "the draft's TS and JS rules catch all 119 planted cases they target (3 of them for rules this entry drops)" (change 1; tools/expected.json:46-48, :386-388, :668-670 at 1395554) | de79257, proposals |
| facts | 7 | minor | breaks | CLAUDE.md section 9 ledger rule: proposals section 3 gives the P001-A.LINT todo row to add when D-NEW-LINT is committed | proposals |
| facts | 8 | minor | breaks | check 6: the open issue names PLR0914, PLR0916 and PLR1702 as Ruff 0.17.6 preview rules | proposals |
| facts | 9 | minor | breaks | index.md's contract and args decision 2: (a) measure.sh prints fo/Makefile before `make -s` (measurements.txt:80-85); (b) each Ruff variant is a printed `--config` or `--ignore` (:9, :16, :22, :28, :42), each tsc run prints the package.json it writes (:115, :123, :130); (c) ruff format runs in the script (:55-57); (d) index.md cites repo.txt:48, 52, 55, 58; (e) section 9 is gone, PATH cites repo.txt:129-136 only | 1395554, de79257 |
| facts | 10 | minor | breaks | M15: the Choice clause naming the uncommitted brief is cut (change 22) | proposals |
| break it | 1 | blocker | breaks | the pocket task and CLAUDE.md:397: as facts 1; change 15 replaces the old change 11, and proposals no longer says the knip claim matches as written | 1395554, de79257, proposals |
| break it | 2 | minor | breaks | the pocket task: as facts 4 | de79257, proposals |
| break it | 3 | minor | breaks | D-170 (`git show <commit>:<path>` brings the tool back): measure.sh and run_detekt.sh take their paths from the environment (`V=${V:?}`), as run/*.sh do; all 7 scripts restored from 1395554 pass `bash -n`, and measure.sh restored by `git archive` reproduces measurements.txt but for timings and the npm log's path | 1395554, de79257 |
| simplicity | 1 | minor | cut | commit 1 rebuilt without 18 synth-check files: the 15 named, and c8/, c8only/ and pyrev/rev/pyproject.toml, which `--config` overrides replace; measure.sh reads bab9f46 and f9d6da7 with `git show`, copies draft/pyproject.lint.toml at run time, runs ruff format at 100 only and passes `--rcfile`; measurements.txt re-made, commits 2 and 3 re-made | 1395554, de79257, c20701e |
| simplicity | 2 | minor | cut | section 9 dropped from measure.sh; index.md's three citations of it removed | 1395554, de79257 |
| simplicity | 3 | minor | breaks | register :6 (measured means a command and its output) and CLAUDE.md:437: as facts 1 | 1395554, de79257, proposals |

Counts: 14 breaks, 2 cuts; none new, none refuted.

## Net change

The reviewed commits 4cc0e4f and 3df4ba3 stayed in the builder's clone and are not merged; their sizes, which backed no claim, were cut (third re-review, simplicity a 0).

## Convergence re-review (9 Dec, at 8094ca5)

facts: pass-with-fixes (2). break it: pass-with-fixes (3). simplicity: pass-with-fixes (1). "change" numbers are the proposals' section 2.

| lens | # | severity | type | resolution | commit |
|---|---|---|---|---|---|
| facts | 1 | major | breaks | CLAUDE.md:437-439 check 6: "at the measured commits:" heads the own counts of entry :23, :24 and :29, after each line's probe, fixture and bab9f46 clauses (changes 4, 26); lizard's timing names them (change 20); the ShellCheck clause says "on bab9f46's shell" (change 27); facts 2's row above and the report are corrected | this commit, proposals |
| facts | 2 | major | breaks | CLAUDE.md:438-439 and register :6: each [documented] fact follows its page, all re-read on 9 Dec 2026 (no page shows a last-updated date); "(rules.md records them)" cut; the pre-merge-commit fact moves to [measured] (measurements.txt:69-71); "This repository" is [measured] with register lines; the Evidence header defines all three labels (changes 23, 25, 28-30) | proposals |
| break it | 1 | minor | breaks | check 6: "every node_modules link in tribe and its worktrees resolves to one old install" in the entry, the brief issue and index.md (change 9) | this commit, proposals |
| break it | 2 | minor | breaks | brief decision 3: Choice 5 reads "when the release asset's published checksum is read and matches (D-159)"; the open issue is gone (change 31) | proposals |
| break it | 3 | minor | cut | rule 16: the report's Hygiene bullet and "; gate ok" are cut; decisions 3 and 4 already require both checks before every commit | proposals |
| simplicity | 1 | minor | breaks | CLAUDE.md:370, :398: every number of the entry and index.md is printed on a line it cites: "from 1,651 to 2,897 lines", "0.251 s at load average 3.58", no worktree count, and hand counts of listed lines cut (changes 2, 6, 7, 9, 13, 14, 19, 20, 24, 26, 27, 32; index.md:7, :27, :43, :49, :50) | this commit, proposals |

Counts: 5 breaks, 1 cut; none new, none refuted.

## Third convergence re-review (9 Dec, at 21d935f): 10 minor, answered by the orchestrator

| Lens | Finding | Type | Answer |
|---|---|---|---|
| facts a 0 | 'CCN 11' names lizard's metric | breaks D-170 | now 'ESLint complexity 11' |
| facts a 1 | the 4 no-regex-spaces findings are uncited | breaks D-170 | cites the B baseline's lint run, plan/repo-map.md:88 |
| facts a 2 | versions with no page or date | breaks D-170 | llm-core, slop and shfmt-py marked not verified; Konsist's version deferred to version 2 ('pinned then'); max-params' default not verified |
| facts a 3 | P006-A.1B is 'Fresh Expo app' in the ledger | breaks D-170 | cites D-180's Status, register :416, and names the ledger title |
| facts a 4, facts b 1 | 'the other file in TESTS' | breaks D-170 | the other two files, integration.mjs (own.txt:42, :253) and canaries.mjs |
| facts b 0 | paths relative to the lab folder | breaks D-170 | full paths |
| facts b 2 | 'are ESM' | breaks D-170 | 'use ESM syntax' (one import or export line each), the only thing repo.txt:171-181 shows |
| simplicity a 0 | Net change sizes back no claim | cut | cut to one line naming the commits |
| break b 0 | machine install paths and scratch sub-folder names in raw outputs | refuted | no written rule masks them: the rules mask the scratch root, UUIDs, hostnames and the network set-up, and the raw outputs stay as printed (D-170) |
| check of these answers (2 reviewers) | the ESM clause added claims no output shows; Konsist's answer misworded | breaks D-170 | clause dropped; answer reworded |
