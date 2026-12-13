# P001-A.S · Review, typed and graded (Rule 72)

## T006: one Opus reviewer, both pairs of lenses (13 Dec 2026, on e0119e7, tool 61ab398, with the head's proposals): no blocker, 2 majors, 10 minors

The reviewer brought the tool back from 61ab398 and re-ran it in a new worktree (14:15:06 to 14:21:06 UTC, exit 0; one-minute
load 2.70 at the start, 10.31 at the end, two mutation runs on the machine). It matches the committed run in every verdict and
size: R2's dex counts (UnusedProbe 0, MainActivity 1 in all 4 builds), the 1302916-byte dex, the mapping's 16075351 bytes and
128881 lines, the 50/0 and 47/3 task counts, R4's two lines and both SDK hashes. Times were slower under load: cold 188.1 s,
warm 59.4, 48.9 and 48.9 s; peaks 3547148, 4452200, 5031396 and 4876552 KiB [measured by the reviewer; output not committed].
Break it: with only `isMinifyEnabled = false` the build failed; with `isShrinkResources = false` too, R2(a) stopped it; R4's
guard failed when pointed at a file the copy writes; a referenced `UnusedProbe` passed every guard (S-E1). No leak: a
count-only check of every proxy, token, key and JVM-option variable found no fragment of 8 or more characters in any output.
No process of the reviewer's was left.

The head ruled on 13 Dec: S-C1 by a new tool commit and a full re-run, the tool reading the builds' own cgroup; S-E1 by a
`usage.txt` check, proved on a copy with the review's change; every minor applied as the review states.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| S-C1: the tool read the cgroup mount root, not the builds' own cgroup (`/proc/self/cgroup`), whose limit is 14338293760 bytes, 94208 under C's; "no cgroup memory limit", "no build ran under C's limit" and "30.4% of MemTotal" were wrong | major, normal work | wrong measurement | The tool reads usage, max usage, limit and `hierarchical_memory_limit` in the builds' own cgroup, found as C's plan.md:29 does (path never printed), with the mount root's limit for comparison, and gives each peak's share of the limit. T007's run reads 14002240 KiB before and after every build (spike.txt:16 and on); the largest peak is 41.6% of it under load (:258), the quiet run's 35.8%. The spec and the proposals say so | d8fad35, 0452eb7, 0715182; proposals (scratch) |
| S-C2: the proposals' CI finding rested on S-C1's premise | minor | wrong premise | Reworded: the builds ran under a 14338293760-byte limit, within 92 KiB of C's; the largest peak is 62.6% of C's headroom and 41.6% of that limit under load (53.9% and 35.8% quiet); the runner's own limit is that pocket's to read | proposals (scratch) |
| S-C3: `scan-logs` reads 10-digit cgroup byte counts that start with 6 or 7 as phone numbers, so a re-run could fail the hygiene block with nothing leaked | minor | hygiene false positive | The tool prints the cgroup figures in KiB with the unit; scan-logs is unchanged and finds 0 hits in the new spike.txt | d8fad35, 0452eb7 |
| S-C4: "each warm build was faster than the last, and its peak higher" held in one run only | minor | over-general claim | "In these two runs", with the review's re-run as the counter-example and a spread over three runs (Against the spec) | 0715182 |
| S-C5: the two SDK hashes' difference was left "inferred, not checked" | minor | open inference | The review's reading: 18 folder entries differ only in size, set by the file system, and a fresh copy gives the same hash; labelled [measured by the review] | 0715182 |
| S-C6: the proposals labelled the two outside writers [measured] while the spec said the tool shows neither | minor | wrong label | The spec names both writers [measured by the review]; the proposals cite review.md, and the P006-A.1B finding adds `-XX:-UsePerfData` and HOME or XDG_DATA_HOME in the run folder [inferred, not built] | 0715182; proposals (scratch) |
| S-C7: the run's end time sat under [measured] but comes from a done line | minor | wrong label | T007's end time is under [documented], from the run commit's message | 0715182 |
| S-C8: two `$` lines printed shell equivalents of counts made in the tool | minor | misleading command line | The dexdump, mapping and `usage.txt` counts say "counted in the tool" on their `$` line (spike.txt:83, :87, :89); the cgroup line says its bytes are divided by 1024 in the tool (:15) | d8fad35, 0452eb7 |
| S-E1: a referenced `UnusedProbe`, removed by R8's optimisation, passed R2(c) | major, evasion | guard gap | R2(c) also needs R8's `usage.txt` to list `dev.tribe.spike.UnusedProbe` alone on a line (the whole class removed) and fails on any `mapping.txt` line naming it. Honest run: 1 and 0 in all 4 builds (:88-90 and repeats). Proof: a dry run on a copy with the review's change stopped after its cold build with "R2(b), R2(c): a mapping.txt line names UnusedProbe; usage.txt does not list UnusedProbe as removed"; its dex still counted UnusedProbe 0, its mapping held one inlined-constructor frame of the class, and its `usage.txt` listed the class only with removed members. Output: `<scratch>/s7-break-probe.txt` (not committed) | d8fad35, 0452eb7, 0715182 |
| S-E2: with only `isMinifyEnabled = false` the build fails before R2(a) | minor | wrong plan wording | The plan's review line: set both `isMinifyEnabled` and `isShrinkResources` to false and see R2(a) stop it | 0715182 |
| S-E3: the failure path's SIGKILL left a Kotlin daemon run file in `~/.local/share/kotlin/daemon` | minor | leftover outside the run folder | On failure the tool runs `./gradlew --stop`, sends SIGTERM by pid, SIGKILL after 10 s, then removes the `kotlin-daemon.*.run` files that were not in that folder before the first build and the hsperfdata files of the JVMs it killed. The S-E1 break run: `--stop`, SIGTERM to 2 pids, none killed, 0 files left; the folder was empty afterwards | d8fad35 |
| S-E4: the proxy's `-D` values stayed in clear in the run's Gradle home, and the failure path kept them | minor | secret at rest | They go into a file of mode 600 (spike.txt:54-55), removed after the stop (:234) and in the failure path (removed in the S-E1 break run); never printed | d8fad35, 0452eb7 |

The fix pass (T007, 13 Dec). The tool is one commit, d8fad35, amended twice before its committed run: the first full run of
the first form (19ab029) stopped in R4's `/tmp` listing (find exit 1: another job's temp folder vanished between find's read
and its stat; output kept in scratch), and find's `-ignore_readdir_race` did not stop that error here, so the listing now
tolerates exit 1 only when every error line is such a vanished entry. The S-E1 proof ran at 19ab029 with the review's change;
19ab029 and d8fad35 differ only in that listing (`git diff --stat`: 6 lines added, 1 removed), so R2's code is the same. The
committed run, 14:55:49 to 15:02:56 UTC, exit 0, ran with two mutation runs on the machine (load 6.01 at the start, 11.31 at
the end): cold 226.4 s, warm 74.9, 60.1 and 51.4 s, peaks 3819352 to 5823744 KiB. The spec keeps the quiet run's times and
peaks from e749796 beside these. The hygiene block was clean on every evidence commit but for two diff hunk headers on the
run commit, which hold `java -version`'s banner, judged false positives (the block then left out only `+` banner lines; S-F3). `secret-scan.sh` with no argument:
total hits 0.

No finding (the review's own list): every figure of the committed run and its arithmetic; the cited register, C and I lines;
the scope (`git diff --name-only` lists only `specs/P001-A.S/` and `evidence/P001-A.S/`); the report line's length and the
"Next: V"; "no entry" (R6: the peak under C's headroom, no keep rule or memory setting beyond I's).

## T008 fix check (one new Opus 5.5 reviewer on the fix diff e0119e7..17c055f; D-213)

0 blockers, 0 majors, 6 minors, none deliberate-only. S-C1 and S-E1 hold: the tool reads the builds' own cgroup (14002240 KiB),
and the S-E1 stop (run at 19ab029) covers d8fad35's R2, the two commits differing only in R4's `/tmp` listing. Every figure,
file:line and sum of the Measured section, this file and the proposals matches 0452eb7 and e749796; scan-logs and a count-only
check of secret and option values found nothing.

| finding | grade | type | answer | commit |
|---|---|---|---|---|
| S-F1: R4's `find` rule accepts any "No such file or directory" line, so a missing `/tmp` would pass with an empty listing (latent: the guard at spike.mjs:250 stops a missing marker first) | minor | loose check | known limit of a tool T009 deletes; no re-run | none |
| S-F2: on failure the tool deletes any new Kotlin daemon run file in the shared folder, possibly another job's | minor | shared-state hazard | known limit of a tool T009 deletes; the daemon's HOME stays P006-A.1B's finding | none |
| S-F3: the spec and this file said the block "leaves out" the two `@@` banner hits; it left out only `+` banner lines | minor | wrong claim | both now say the hits were judged false positives; the block (plan.md:68) also leaves out `@@` headers | this commit |
| S-F4: the quiet run's end-of-part loads (4.98 to 6.17) were dropped, and the cold build's 6.01 start was called "about 11" | minor | uneven comparison | both runs' end-of-part loads side by side in the spec and the proposals | this commit |
| S-F5: the report line put the loaded 62.6% beside quiet times | minor | mixed figures | "peak at most 62.6%" (154 characters) | this commit |
| S-F6: spec.md:46 cited spike.txt:16 for a byte figure it prints in KiB | minor | wrong unit | "14002240 KiB (spike.txt:16), 14338293760 bytes [inferred: computed]", in the spec and the proposals | this commit |

The head's ruling: F3 to F6 fixed by the head in one commit; F1 and F2 are limits of a tool that T009 deletes, so no follow-up; no
third reader (no new blocker or major, D-213).
