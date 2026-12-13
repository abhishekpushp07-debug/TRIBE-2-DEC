# P001-A.Q · Plan

A doc pocket (D-167) with one throwaway measuring tool (D-195 :722, as P001-A.F's): one tool, one output, one review file, and
texts the head folds. No production code, no tests, no red log, no defect list.

| file | change |
|---|---|
| `specs/P001-A.Q/spec.md`, `plan.md`, `tasks.md` | new (T001); the spec's Measured section filled by T004 |
| `evidence/P001-A.Q/spike.mjs` | new in the tool commit (T002); deleted in the closing commit (T009); back with `git show` |
| `evidence/P001-A.Q/spike.txt` | new: R1 to R4, the tool's output unchanged, its first line naming the tool's commit and path (T003) |
| `evidence/P001-A.Q/review-rerun.txt` | new in the fix pass (T007): the T006 reviewer's re-run at the tool commit, unchanged |
| `evidence/P001-A.Q/review.md` | new: the review's typed findings and their answers (T006 to T008) |
| `<scratch>/proposals.md` (not committed) | an entry for `plan/02-decision-register.md` only if D-196's numbers do not hold; Q's section, report line and row Q for `reports/P001-A.md`; the line for `HANDOFF.md`; the reason line for P001-A.X (T005) |

No suite run: before the fold the pocket changes only `specs/P001-A.Q/` and `evidence/P001-A.Q/`; nothing imports the tool, and
the reviewer checks the claim with `git diff --name-only`. Skills (rule 17, D-198): spec-kit (spec, plan and tasks first),
lean-context (one tool, its output in one file).

## The tool (T002 writes it; R1 to R4)

`evidence/P001-A.Q/spike.mjs`, Node 24.7 or later, no dependencies, one file, shaped as F's tool (the `git show` on
the first line of F's `spike.txt`): its `run`, `$ ` lines, `median` and spread, masks and load lines. It needs no root, no
PostgreSQL, no port and no `npm ci`. It takes one argument, a new clean worktree of the tool commit, refuses to run from any other
worktree, with any change in the whole tree (`git status --porcelain`; under `--dry` only the tool may differ), without
`crypto.argon2`, or with `UV_THREADPOOL_SIZE` or `NODE_OPTIONS` set, and writes everything to stdout. `--dry` makes 2 runs per
series and allows an uncommitted tool; its output is never committed. Its steps, in order:

1. Header: the commit (`git rev-parse --short HEAD`) and `git show <commit>:evidence/P001-A.Q/spike.mjs`, UTC time,
   `node --version`, `nproc`, the CPU model name, the load average, and `UV_THREADPOOL_SIZE: unset (Node's default)`.
2. The parent spawns each series as a new child of the same `node` binary with `--series <name>` and only `PATH` in its
   environment, prints `/proc/loadavg` before and after it, and prints the child's rows. The child makes its pepper with
   `crypto.randomBytes(32)`, its test PINs from a counter, and its stored hashes before its first timed run; none is printed.
3. R1: series `argon2id` and `scrypt`, 10 runs each, one hash at a time (parameters as R1 says). One row per run in ms (two
   decimals); then median, minimum, maximum, and "first run" with its value.
4. R2: series `checks`. The limiter is a counter and a FIFO array, in the tool only: at most 2 hashes run, the rest wait. Each run
   puts 64 checks in at once (32 right, 32 wrong PINs), awaits all, and prints seconds, checks a second, the largest number in
   flight and the count of wrong answers; a largest number other than 2 or any wrong answer stops the tool.
5. R3: series `idle`, `nocap` and `cap`, 10 runs each: queue nothing, 64 direct `crypto.argon2` calls, or 64 through the
   limiter; then one `dns.lookup("localhost")` timed to its callback; then await the 64. A failed lookup or a non-loopback answer
   stops the tool. One row per run in ms; then median, minimum, maximum and the first run.
6. Load average at the end.

Masks (R6): the tool replaces its worktree's parent with `<scratch>`, the IPv4 and IPv6 loopback addresses with `<loopback>` and any UUID with
`<uuid>` before printing. On any failure it kills its live child by pid and exits non-zero with the command and exit code only.
At D-196's figures the whole run takes under a minute [inferred].

## The run (T003, once, at the tool commit)

From the main checkout: make a new detached worktree of the tool commit in the scratch folder, then
`env -u NODE_OPTIONS PATH=/opt/node24/bin:$PATH node <scratch>/q-run/evidence/P001-A.Q/spike.mjs <scratch>/q-run > <scratch>/spike.txt`
(the session's shell sets `NODE_OPTIONS`, which the tool refuses), copy the
file unchanged to `evidence/P001-A.Q/spike.txt`, and remove the worktree with `git worktree remove --force`. It runs only on the
head's word, when no other heavy job runs here: a mutation run is going on as this is written, and T003 waits for its end. A run
that fails a guard is fixed in the tool (a new tool commit) and run again in full; the output is never edited (R5).

## Hygiene block (R6; before each evidence commit, on the staged files)

```bash
O='specs/P001-A.Q evidence/P001-A.Q/spike.txt evidence/P001-A.Q/review-rerun.txt evidence/P001-A.Q/review.md'   # the outputs and the spec, not the tool's source
git diff --cached --name-only -- $O | xargs node scripts/scan-logs.mjs
git diff --cached -U0 -- $O | grep -niE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|/[t]mp/|/[h]ome/|/[r]oot/|[Pp][Rr][Oo][Xx][Yy]=|[0-9a-f]{32,}|[A-Za-z0-9+/]{40,}={0,2}|([0-9]{1,3}\.){3}[0-9]{1,3}' || echo clean
bash scripts/secret-scan.sh --staged
```

The two long-string patterns catch hex of 32 characters or more (a value of 16 bytes or more) and standard base64 of 40
characters or more (about 30 bytes or more); they miss a 16-byte salt or nonce in base64 (24 characters), any value in base64url
and colon-separated hex (the review's Q-E2, built). The tool prints no salt, pepper or nonce: the child prints only times and
counts, and the parent discards its stderr (lines 29 and 77 of the tool at 8197022).

## Review (D-226 L3: one Opus review; the precedent is P001-A.F's T006)

One Opus reviewer with both pairs of lenses, since there is no production diff: correctness, with a spec and fact check (every
number against `spike.txt`, every label, cited line and the cheat sheet's quotes); and evasion in normal work, with break it and
reproduce (bring the tool back, re-run it in a new worktree, set `UV_THREADPOOL_SIZE` and see it refuse, raise the cap in a copy
and see the guard stop it, try a leak the masks or the hygiene block miss). Findings typed and graded (Rule 72) in
`evidence/P001-A.Q/review.md`; the head rules. One fix pass answers each blocker and major (a tool change is a new tool commit and
a full re-run); then one new reviewer reads the fix diff, only if the fix pass ran. At most 2 versions (D-226). Minors go to a
follow-up pocket.

## The fold (T010, T011)

- Register: an entry (the next free id then) only if one of R7's lines fails; otherwise none.
- `reports/P001-A.md`: Q's section of at most 5 lines and row Q's report line of at most 160 characters (D-177);
  `HANDOFF.md`: one line. The head checks T010's paste against T005's exact text.
- The closing commit (T009) comes before the fold, so the merge brings no tool to tribe's tree. Then the gate and both checks of
  `scripts/summaries.mjs`; merge with `--no-ff`; check again. After the merge, `python3 scripts/progress.py mark P001-A.Q done`.

## Cost estimate per task group (D-213, D-226; list prices; Opus unless marked)

| Group | Tasks | Estimate |
|---|---|---|
| Aim | T001 (this version) | $5 |
| Build | T002 tool, Node doc reads and dry run $5; T003 run, hygiene, commit $1.50; T004 measured figures, simplify pass $2 | $8.50 |
| Records | T005 proposals | $1.50 |
| Review | T006 review with re-run $4; T007 fix pass $2.50 ($0 if no blocker or major); T008 fix check $2 ($0 if no fix pass) | $8.50 |
| Close | T009 closing commit and T010 paste $0.50 Sonnet 5.5 (Opus $1 if retagged); T011 fold and merge $2; T012 mark $0.50 | $2.50 and $0.50 Sonnet |
| | **Total (T001 to T012)** | **about $26 Opus and $0.50 Sonnet** |

The cap is $30, row P001-A.Q's high and max in `plan/05-builders-all.csv` (low $15). A group that reaches twice its line, or the
pocket at $30, stops; the head finds out why and re-plans before spending more. With no blocker or major, the total is about $22.

## Risks

- Other jobs' load moves the times; the run waits for the head's word, the 10 runs give a spread, and the load average is
  printed at both ends of each part.
- This machine is not the instance: its CPU count and model are printed, and every figure says "here".
- scrypt at N=2^17 takes about 128 MiB per hash [inferred]; R1 runs one at a time, and R2 and R3 use Argon2id only.
- The first hash of a process starts libuv's pool threads; each series runs in its own process, so its first run is named apart.
