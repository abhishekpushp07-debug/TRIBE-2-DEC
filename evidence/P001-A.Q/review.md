# P001-A.Q · Review, typed and graded (Rule 72)

## T006: one Opus reviewer, both pairs of lenses (13 Dec 2026, on b242c2b): no blocker, 1 major, 5 minors, 1 deliberate-only

The reviewer brought the tool back from 8197022 and re-ran it in a new worktree (12:45 UTC), every guard passed, its output
unchanged in `evidence/P001-A.Q/review-rerun.txt`: medians Argon2id 34.71 ms, scrypt 355.09 ms, 76.2 checks a second, lookups
idle 0.13 ms, no cap 368.46 ms, cap 1.39 ms, at a 1-minute load of 0.18 to 1.00 [measured]. Each refusal, run for real, exited 1
with its fixed message and nothing on stderr (`UV_THREADPOOL_SIZE` 4 or empty, `NODE_OPTIONS` set, an untracked file with and
without `--dry`, another worktree, a subdirectory, a cap of 3 without `--dry`); a cap of 3 with `--dry` stopped at R2.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| Q-C1: "Argon2id: does not hold" does not reproduce: the committed median, 48.88 ms, is 0.48 ms over the band's top, and the re-run at 8197022 gives 34.71 ms (27.18 to 39.24), inside it | major, normal work | wrong verdict | The line is "not settled here", with both runs cited; the other two lines hold in both runs; R7's register entry is not due (the head's ruling) | 901b20c |
| Q-C2: "the run does not say why" (R2's interval per slot, 28.8 ms, against R1's median, 48.88 ms) can be answered from the tool and the two runs | minor | missing reading | The review's reading, labelled [inferred]: R1 times one hash alone; R1's fastest is within about 1 ms of R2's interval per slot in both runs (28.01 against 28.8 ms, 27.18 against 26.2 ms), so a hash costs about 26 to 29 ms here and R1's median adds a delay from the machine that varies from run to run | 901b20c |
| Q-C3: the success test "figures inside the stated spread or explained by load" fails for 2 of the 6 re-run medians (checks 76.2, no cap 368.46), and the load lines cannot show load explains them | minor | wrong test | Replaced: a re-run is judged by its guards and by each R7 verdict; its medians move with the machine | 901b20c |
| Q-C4: `docs/CLAUDE-DETAIL.md:160-161` is cited for judging by the median; :160 is "At least 10 runs", :161 the rule for beating a rival (median and 90th percentile) | minor | wrong citation | Cites :160 for 10 runs and names the median-only verdict as Q's own (the bands the head's [inferred]), in both places | 901b20c |
| Q-E1: `/proc/loadavg` counts only this guest's tasks and updates every 5 s, so the load lines show no contention and never show steal; steal here is not zero (34,527 ticks since boot) | minor | measurement limit | A stated limit, no tool change: the spec says what the load lines cannot show, with the reviewer's steal count [measured by the reviewer, not committed]; P007-A.PIN's re-run should print the change in steal at both ends of each series | 901b20c |
| Q-E2: the plan says the long-string patterns catch a pepper, salt or hash as hex or base64; they miss a 16-byte value in base64, base64url and colon-separated hex (built: 3 of 8 test values caught) | minor | overclaim | The plan's claim narrowed to what the patterns catch; it says the tool prints no salt, pepper or nonce (the child prints only times and counts; its stderr is discarded) | 901b20c |
| Q-E3: `--series <name>` run directly skips every guard in the parent and keeps the caller's environment (deliberate-only) | minor, deliberate-only | missing guard | Known limit: it needs a deliberate act, and the tool is deleted in the closing commit | - |

The head's ruling (13 Dec 2026): Q-C1 is accepted as "not settled here". Two runs at one commit split on the Argon2id line, so
it has not failed: R7's register entry is not due, the cap of 2 and D-196's parameters stand, and P007-A.PIN re-runs R1 to R3
at the instance size. Q-E3 stays a known limit. The minors are answered here, since each is a sentence. No answer changes the
tool, so there is no new tool commit and no re-run; the reviewer's re-run is committed unchanged as
`evidence/P001-A.Q/review-rerun.txt`.

## T008: the fix check, one new Opus reviewer, both pairs of lenses (13 Dec 2026, on dbbbdf7; fix diff b242c2b..dbbbdf7): no blocker, no major, 11 minors

All seven findings above are closed. `cmp` of review-rerun.txt against the reviewer's output printed nothing; the hygiene block
on a throwaway clone printed clean; every figure in the spec, this file and the proposals matches its line. No run of the tool.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| Q8-1: T005's done line still named an entry D-NNN | minor | stale line | Says the head ruled no entry | dcedac7 |
| Q8-2: the success test gave no pass condition; R7 had no case for two runs that split | minor | missing rule | R7 gains the "not settled here" case; a re-run passes on its guards | dcedac7 |
| Q8-3: "R1's fastest equals R2's interval" (they differ by 0.79 and 0.98 ms) | minor | overclaim | "within about 1 ms of", here and in the spec | dcedac7 |
| Q8-4: a bare ":62" meant rerun:62 | minor | ambiguous citation | "rerun:62" | dcedac7 |
| Q8-5: "the patterns miss any value in base64url" is too strong (built) | minor | overclaim | Narrowed to a value whose every 40 characters hold a `-` or `_` | dcedac7 |
| Q8-6: the re-run's 5- and 15-minute loads were higher than the committed run's | minor | missing context | Stated, measured, cause not known | dcedac7 |
| Q8-7 to Q8-10: the proposals gave an inferred figure as the reason for no entry, an unlabelled vCPU claim, "1 to 3 ms", a 155-character report line, a wrong refresh note, a stale commit id and a stale note | minor | stale or overclaiming text (not committed) | The head corrected the proposals; the fold pastes them | not committed |
| Q8-11: "once V or P002-A.Q names it" against "V and P002-A.Q" elsewhere | minor | inconsistent wording | "once V and P002-A.Q choose it" | dcedac7 |

The head's ruling: no third reader (no blocker or major, D-213); every minor is answered here.
