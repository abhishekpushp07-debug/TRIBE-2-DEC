# P001-A.F · Review, typed and graded (Rule 72)

## T006: one Opus reviewer, both pairs of lenses (13 Dec 2026, on 6ee6ede): no blocker, 2 majors, 5 minors

The reviewer brought the tool back from a3c9a79 and re-ran it in a new worktree (09:18 UTC): the same versions, every guard
passed; taking :8002 first stopped run 1; a planted 500 stopped the run at the first-N count; the hygiene block printed clean.
Its medians: 0.396 s to listening, 0.425 s to healthy, RSS 132,648 KiB at N, build peak 467,402 KiB (5.02%), at a load average
of 0.21 to 3.21 [measured].

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| F-C1: R2 cites "CLAUDE.md:160"; CLAUDE.md has 116 lines at dc199cf, and the rule (10 runs, the median) is `docs/CLAUDE-DETAIL.md:160-161`, which says nothing of a spread | major, normal work | wrong citation | Cited; the spread is named as F's own addition | T007 spec commit |
| F-E1: the clean-tree check read `git status --porcelain -- <tool>`, so a changed `apps/api` file ran unmarked under the tool commit's name (built, in a copy) | major, normal work | wrong code | The tool refuses unless the whole tree is clean; under `--dry` only the tool may differ (refusal built in the dry run) | c2b16e1 |
| F-E2: a failing child's whole stderr went into the `# STOPPED:` line (100 lines of npm help and an unmasked log path in root's home folder; built), and the hygiene grep did not read that folder | minor | leak | The command and its exit code only; the grep reads root's home folder and ignores case | c2b16e1, fe1eefb |
| F-E3: "poll interval 2 ms" was the sleep after a refused try, printed as a constant; measured gaps reach 6 ms, and 45 ms for the first try (fetch's lazy load) | minor | wrong label | The largest gap per run is measured and printed as the resolution; fetch is warmed before the first spawn | c2b16e1 |
| F-E4: the R3 guard did not check the body's `status` value or that `type`, `title` and `correlationId` are present (deliberate-only) | minor | missing guard | Checked | c2b16e1 |
| F-C2: R7 says every command is a `$ ` line; the reads, builds, spawns and stopped requests had none | minor | output gap | Each has its `$ ` line; the spawn line names `$URL`, never the URL | c2b16e1 |
| F-E5: the re-run's memory fell outside the stated spread (after N 127,424 to 137,396 KiB against 128,924 to 130,040) at a load of 3.1 to 3.2 against 1.4 to 1.5 | minor | wording | The Measured section, refilled from the new run, says the spread depends on load and gives both ranges | T007 spec commit |

The head's ruling: the tool is throwaway and deleted in the closing commit, so its minors are fixed in the same new tool commit
rather than handed to a follow-up pocket. F-E1 changes the tool, so the run is repeated in full at c2b16e1 on a quiet machine
(ruling F4), after the CRUCIAL mutation runs end; its output replaces `spike.txt` unedited.
