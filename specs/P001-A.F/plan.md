# P001-A.F · Plan

A doc pocket (D-167) and a throwaway prototype (D-195, register :722): one tool, one output, one review file, and texts the head
folds. No production code, no tests, no red log, no defect list.

| file | change |
|---|---|
| `specs/P001-A.F/spec.md`, `plan.md`, `tasks.md` | new (T001); the spec's Measured section filled by T004 |
| `evidence/P001-A.F/spike.mjs` | new in the tool commit a3c9a79 (T002), made again in the tool commit c2b16e1 (T007 fix pass); deleted in the closing commit (T009); back with `git show` |
| `evidence/P001-A.F/spike.txt` | new: R1 to R5, the tool's output unchanged, its first line naming the tool's commit and path (T003; replaced by the run at c2b16e1 in T007, 91569b1) |
| `evidence/P001-A.F/review.md` | new: the review's typed findings and their answers (T006 to T008) |
| `<scratch>/proposals.md` (not committed) | an entry for `plan/02-decision-register.md` only if ruled; F's section, report line and row F for `reports/P001-A.md`; the line for `HANDOFF.md` (T005) |

No suite run: before the fold the pocket changes only `specs/P001-A.F/` and `evidence/P001-A.F/`. Nothing imports the tool, and
no test, lint rule or gate check reads `evidence/` except `node scripts/gate.mjs check`'s own scans; the reviewer checks the
claim with `git diff --name-only`. Skills (rule 17, D-198): spec-kit (spec, plan and tasks first), lean-context (one tool, its
output in one file).

## The tool (T002 writes it; R1 to R5)

`evidence/P001-A.F/spike.mjs`, Node 24, no dependencies, one file of 150 lines at a3c9a79 and 157 at c2b16e1. It runs as root (the bootstrap and
`runuser` need it), takes one argument, a new clean worktree of the tool commit, refuses to run from any other worktree or unless
the whole tree is clean (under `--dry` only the tool may differ), and writes everything to stdout. `--dry` makes the short run of ruling F4 (1 start, N=50, 1 build) and
allows an uncommitted tool; its output is never committed. Every part prints `/proc/loadavg` at its start and end (F4). Its
steps, in order, each printing `$ ` and the command before the output:

1. Header: the commit (`git rev-parse --short HEAD`) and `git show <commit>:evidence/P001-A.F/spike.mjs`, UTC time, `nproc`,
   the load average, `node --version`, and whether `/proc/sys/vm/drop_caches` is writable (`test -w`, never written; R5).
2. `npm ci --no-audit --no-fund` in the worktree (seconds, exit code). R1: installed versions from each
   `node_modules/<package>/package.json`; published ones from `npm view` and nodejs.org's `index.json`; a failed read prints
   "unreachable" and the exit code only.
3. R4, build: 10 times `tsc -b --clean` then `tsc -b` of the API project with the repository's `node_modules/typescript`, the
   build wrapped in `python3 -I -c` that runs it with `subprocess.run` and prints its exit code and
   `resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss`; seconds from the tool's monotonic clock. A failed build stops the
   tool.
4. The shared cluster: the bootstrap with no arguments (a no-op when it runs; E measured 0.285 s), then the app role's URL read
   from the shared env file's `PG_APP_USER_URL` line into the child's environment only. Nothing prints the URL or the file.
5. R2, R4, R5: 10 runs. Each checks that :8002 refuses a connection, spawns `node apps/api/dist/src/main.js` with a minimal
   environment (`PATH`, `DATABASE_URL`, `PORT=8002`; no `NODE_OPTIONS`, `NODE_COMPILE_CACHE` or `API_ENABLE_TEST_PROBE`),
   timestamps the `listening` line on its stdout, polls `GET /api/health` with a 2 ms sleep after each refused try (fetch warmed once before the first
   spawn; the largest gap between the starts of two tries is measured and printed per run) until a 200
   with `db: true`, checks the pid is alive, reads `VmRSS` and `VmHWM` by name from its `/proc/<pid>/status`, sends 1000
   requests 10 at a time, reads again, sends 1000 more, reads again, counts any answer that is not 200 with `db: true` (a count
   above 0 stops the tool), then sends SIGTERM to that pid and waits up to 5 s for exit code 0. One tab-separated row per run, its largest gap included;
   then median, minimum and maximum of each column.
6. R3: a private 18 cluster as E's restarts made it (`evidence/P001-A.E/restarts.txt:2-3`): `mktemp -d` under `/var/tmp`,
   mode 755, a free port from the kernel, the bootstrap with that folder's `data` as `PGDATA` and that port as `PGPORT`; the URL
   from that folder's env file into the child only. One API process; a 200 and a `curl -si`; the bootstrap's `stop`; three
   requests (status, content type, the body's keys and `code`, `retry-after`, milliseconds) and a `curl -si`; pid alive; the
   bootstrap again, then polls for 200 with `db: true` for up to 10 s, same pid; the `db_idle_error` count from its stdout;
   SIGTERM, exit 0; the bootstrap's `stop` and `rm -rf` of the folder.
7. Load average at the end.

Masks (R7): the tool replaces its worktree's parent with `<scratch>`, the private folder with `<pgtmp>`, the IPv4 loopback address with
`<loopback>` and any UUID with `<uuid>` before printing, and prints only the `msg` and `code` of the API's log lines. Every
process it starts it stops by its own pid, and on any failure it stops the API child and the private cluster before exiting
non-zero.

## The run (T003, once, at the tool commit)

From the main checkout, as root: make a new detached worktree of the tool commit directly in the scratch folder, then
`PATH=/opt/node24/bin:$PATH node <scratch>/f-run/evidence/P001-A.F/spike.mjs <scratch>/f-run > <scratch>/spike.txt`, copy the file
unchanged to `evidence/P001-A.F/spike.txt`, and remove the worktree with `git worktree remove --force`. It runs only on the
head's word, when no other heavy job runs here (after the CRUCIAL final runs end) and no other session needs :8002 (ruling F4).
T002's dry run (`--dry`, the tool not yet committed, on 0d2a616) took under a minute at load 3.5 to 4.1 and passed every guard;
its output is not committed.
A run that fails a guard is fixed in the tool (a new tool commit) and run again in full; the output is never edited (R6).

## Hygiene block (R7; before each evidence commit, on the staged files)

```bash
O='specs/P001-A.F evidence/P001-A.F/spike.txt evidence/P001-A.F/review.md'   # the outputs and the spec, not the tool's source
git diff --cached --name-only -- $O | xargs node scripts/scan-logs.mjs
git diff --cached -U0 -- $O | grep -niE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|/[t]mp/|/[h]ome/|/[r]oot/|[Pp][Rr][Oo][Xx][Yy]=|postgres(ql)?://|([0-9]{1,3}\.){3}[0-9]{1,3}' || echo clean
bash scripts/secret-scan.sh specs/P001-A.F evidence/P001-A.F
```

The grep keeps flagging paths under `/var/tmp` (ruling G3): the tool prints its private cluster's folder as `<pgtmp>`. Only the tool's
source holds that path, as code, and the closing commit deletes it, so the grep reads the outputs and the spec, not the tool.

## Review (Rule 70 as D-213 amends it; the precedent is P001-A.C's T005 to T007)

One Opus reviewer with both pairs of lenses, since there is no production diff: correctness, with a spec and fact check (every
number against `spike.txt`, every label and cited line); and evasion in normal work, with break it and reproduce (bring the
tool back, re-run it in a new worktree, take :8002 first and see the run stop, plant a 500 in a copy and see the count stop it,
try a leak the masks or the hygiene block miss). Findings typed and graded (Rule 72) in `evidence/P001-A.F/review.md`; the head
rules. One fix pass answers each blocker and major (a tool change is a new tool commit and a full re-run). Then one new reviewer
reads the fix diff (the fix check), only if the fix pass ran; a third only for a new blocker or major. Minors go to a follow-up
pocket.

## The fold (T010, T011)

- Register: D-224 (or the next free id then) only if an installed major has no security fixes on the read date (ruling G1:
  "not documented" is unknown); otherwise the report line carries the gaps, and the Express finding's reason line goes to P001-A.X.
- `reports/P001-A.md`: F's section of at most 5 lines and row F's report line of at most 160 characters (D-177), labelled as
  D-195 says; `HANDOFF.md`: one line. The head checks T010's paste against T005's exact text.
- The closing commit (T009) comes before the fold, so the merge brings no tool to tribe's tree. Then the gate and both checks of
  `scripts/summaries.mjs`; merge with `--no-ff`; check again. After the merge, `python3 scripts/progress.py mark P001-A.F done`;
  no `record` run (R6).

## Cost estimate per task group (D-213; list prices; Opus unless marked)

| Group | Tasks | Estimate |
|---|---|---|
| Aim | T001 (this version) | about $8 (the head's estimate) |
| Build | T002 tool and dry run $6 (done with the rulings' amendment and T004's reads, about $10); T003 run, hygiene, commit $2; T004 measured figures, simplify pass $2 | $10 |
| Records | T005 proposals | $2 |
| Review | T006 review $5; T007 fix pass $3 ($0 if no blocker or major); T008 fix check $2.50 ($0 if no fix pass) | $10.50 |
| Close | T009 closing commit and T010 paste $0.50 Sonnet 5.5 (Opus $1 if retagged); T011 fold and merge $2; T012 mark $0.50 | $2.50 and $0.50 Sonnet |
| | **Remaining (T003 to T012)** | **about $19 Opus and $0.50 Sonnet** |

The stop is twice the estimate (D-213): a group that reaches twice its line, or the pocket at $38 for T003 to T012, stops; the
head finds out why and re-plans before spending more. With no blocker or major, T007 and T008 cost nothing and the rest is
about $13.50.

## Risks

- Other sessions' load moves the times; the 10 runs give a spread, and the load average is printed at both ends.
- :8002 may be taken by another session's API; the guard stops the run instead of timing someone else's process.
- The registry or nodejs.org may not answer at run time; R1 then prints "unreachable" and the aim's read stands, dated.
- The first start after the builds finds the files freshly written and cached; it is named apart, not dropped.
