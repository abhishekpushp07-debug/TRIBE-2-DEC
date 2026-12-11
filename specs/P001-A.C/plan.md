# P001-A.C · Plan

A doc pocket (D-167): no code, no tests, no red log, no defect list. One evidence file, one review file, and texts the head folds.

| file | change |
|---|---|
| `specs/P001-A.C/spec.md`, `plan.md`, `tasks.md` | new (T001); the spec's table and to-read list filled by T003 |
| `evidence/P001-A.C/resources.txt` | new: R1 to R3, the raw output of the commands below (T002) |
| `evidence/P001-A.C/review.md` | new: the review's typed findings and their answers (T005 to T007) |
| proposals in the scratch folder (not committed) | the R5 entry for `plan/02-decision-register.md`; C's section, its report line and the new row C for `reports/P001-A.md`; the line for `HANDOFF.md` (T004) |

No suite run: the pocket changes only `specs/P001-A.C/` and `evidence/P001-A.C/` before the fold, which no test, lint rule or
scan reads beyond what `node scripts/gate.mjs check` runs; the reviewer checks that claim with `git diff --name-only`.
Skills (rule 17, D-198): spec-kit (spec, plan and tasks first), lean-context (one command block, its output in one file).

## The commands (T002 runs them exactly; R1 to R3)

From the main checkout: make a new worktree of the start commit and a new empty folder, both directly in the scratch folder,
then run this block saved as a file in the scratch folder, with the two folders as its arguments:
`bash <scratch>/measure.sh <scratch>/c-measure <scratch>/c-probe > <scratch>/resources.txt`. Afterwards remove the worktree
with `git worktree remove --force` and the empty folder with `rmdir`. Nothing is installed, no service is started, and nothing
outside the two folders is written (the npm cache in the home folder may grow).

```bash
set -eu
W=$1; S=$2   # W: a new clean worktree of the start commit, S: a new empty folder, both directly in the scratch folder
cd "$W"; export PATH=/opt/node24/bin:$PATH; SCR=$(dirname "$W")
echo "# P001-A.C resources: the commands of specs/P001-A.C/plan.md at $(git rev-parse --short HEAD), $(date -u +%FT%TZ), node $(node --version)"
MEM=/sys/fs/cgroup/memory$(awk -F: '$2=="memory"{print $3}' /proc/self/cgroup)   # own cgroups: paths never printed (they hold an id)
CPU=/sys/fs/cgroup/cpu$(awk -F: '$2=="cpu"{print $3}' /proc/self/cgroup)
echo '$ nproc; nproc --all; grep MemTotal /proc/meminfo'; nproc; nproc --all; grep MemTotal /proc/meminfo
echo '$ cat $MEM/memory.limit_in_bytes $CPU/cpu.cfs_quota_us $CPU/cpu.cfs_period_us'
cat "$MEM/memory.limit_in_bytes" "$CPU/cpu.cfs_quota_us" "$CPU/cpu.cfs_period_us"
echo '$ findmnt -no FSTYPE,OPTIONS /; df -B1 --output=size,used,avail /'; findmnt -no FSTYPE,OPTIONS /; df -B1 --output=size,used,avail /
echo '$ ls /usr/lib/postgresql; test -e <main checkout>/.pgdata && echo present || echo absent'
ls /usr/lib/postgresql; test -e "$(git rev-parse --path-format=absolute --git-common-dir)/../.pgdata" && echo present || echo absent
echo '$ du -sb --exclude=.git --exclude=node_modules . | cut -f1; du -sb "$(git rev-parse --git-common-dir)" | cut -f1'
du -sb --exclude=.git --exclude=node_modules . | cut -f1; du -sb "$(git rev-parse --git-common-dir)" | cut -f1
echo '$ npm ci --no-audit --no-fund (seconds); du -sbc $(find . -name node_modules -type d -prune) | tail -1; files under node_modules'
t0=$(date +%s.%N); npm ci --no-audit --no-fund >/dev/null 2>&1; t1=$(date +%s.%N); echo "seconds $(echo "$t1 - $t0" | bc)"
du -sbc $(find . -name node_modules -type d -prune) | tail -1 | cut -f1; find . -path '*/node_modules/*' -type f | wc -l
echo '$ du -sb <scratch>; du -sb ~/.gradle ~/android-sdk ~/.npm'
du -sb "$SCR" | cut -f1; du -sb "$HOME/.gradle" "$HOME/android-sdk" "$HOME/.npm" 2>&1 | sed "s#$HOME#~#"
echo '$ cat /proc/loadavg   # start'; cut -d' ' -f1-3 /proc/loadavg
echo '$ 10 runs: run, Avail before, after a 256 MiB write with fsync, after the delete, drop; cgroup usage, rss, cache, peak; MemAvailable kB'
for i in $(seq 10); do
  sync; a=$(df -B1 --output=avail / | tail -1)
  dd if=/dev/zero of="$S/probe" bs=1M count=256 conv=fsync status=none; sync; b=$(df -B1 --output=avail / | tail -1)
  rm "$S/probe"; sync; c=$(df -B1 --output=avail / | tail -1)
  m=$(awk '$1=="total_rss"||$1=="total_cache"{printf "%s ", $2}' "$MEM/memory.stat")
  echo "$i $a $b $c $((a-b)) $(cat "$MEM/memory.usage_in_bytes") $m$(cat "$MEM/memory.max_usage_in_bytes") $(awk '/^MemAvailable/{print $2}' /proc/meminfo)"
done
echo '$ cat /proc/loadavg   # end'; cut -d' ' -f1-3 /proc/loadavg
```

The output goes to `evidence/P001-A.C/resources.txt` unchanged, except that its first line also names the commit it was
committed at, as P001-A.D's evidence does. The head's dry run of this block at bc6df97 took under a minute.

## Hygiene block (R6; before the evidence commit, on the staged files)

```bash
git diff --cached --name-only -- evidence/P001-A.C specs/P001-A.C | xargs node scripts/scan-logs.mjs
git diff --cached -U0 -- evidence/P001-A.C | grep -nE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|/tmp/|/home/|[Pp][Rr][Oo][Xx][Yy]=|([0-9]{1,3}\.){3}[0-9]{1,3}' || echo clean
bash scripts/secret-scan.sh specs/P001-A.C evidence/P001-A.C
```

## What T003 writes (R4, R5)

- The table's measured cells: Avail and the reserve (Size minus Used minus Avail), the drop's median and range against
  268435456; each R2 consumer; the cgroup limit against D-157's; the headroom at the median usage. One open point is written as
  measured, not explained away: if MemAvailable and the cgroup's rss disagree (the dry run showed about 1 GB in use by the
  first and 5.9 GB by the second), the note says so and names the cgroup limit as the bound, labelled inferred.
- TR4, if its page is reachable; the other to-read items stay as they are.
- A simplify pass (D15, D16): lines of the spec before and after, kept for the report line.

## Review (Rule 70 as D-213 amends it; the precedent is P001-A.B's T015 to T017)

One Opus reviewer with both pairs of lenses, since there is no production diff: correctness, with a spec and fact check (every
cell, label and line cited); and evasion in normal work, with break it and reproduce (re-run the block at the start commit,
compare constants and ranges, try a leak the hygiene block misses). Findings typed and graded (Rule 72) in
`evidence/P001-A.C/review.md`; the head rules. One fix pass answers each blocker and major; then one new reviewer reads the fix
diff (the fix check), only if the fix pass ran. Minors go to a follow-up pocket. Because T002 and T008 are Sonnet trial jobs
(Rule 33), each gets a second independent Opus reader: for T002 the fix-check reviewer reads it in full even if no fix pass ran;
for T008 the head's check of the pasted text against T004's exact text at the fold.

## Cost estimate per pocket (D-213; list prices; Opus unless marked)

| Task | Pocket | Estimate |
|---|---|---|
| T001 | Aim, spec, plan and tasks, with one dry run of the block | about $10 |
| T002 | `[hands]`: run the block, hygiene, commit | $0.50 (Sonnet 5.5) |
| T003 | The note: table, to-read, simplify pass | $3 |
| T004 | Proposals: the entry, the report section and line, row C, the HANDOFF line | $2 |
| T005 | Review: one reviewer, both pairs of lenses, doc only | $4 |
| T006 | Fix pass, blockers and majors only ($0 if none) | $1.50 |
| T007 | Fix check, or the trial's second reader of T002 | $2.50 |
| T008 | `[hands]`: paste T004's exact text | $0.30 (Sonnet 5.5) |
| T009 | Fold the entry, gate, merge | $2 |
| T010 | `mark P001-A.C done` | $0.50 |
| | **Remaining (T002 to T010)** | **about $15.50 Opus and $0.80 Sonnet** |

The stop line is twice the remaining estimate (D-213): at $33, the head stops and re-plans. If the head rules T002
`[head-band]` instead (its kind, running exact commands, is not on Rule 33's first trial list), T002 costs about $1.50 Opus and
T007 is needed only after a fix pass: about $14.50 in all.

## Risks

- Other sessions' work moves Avail and the cgroup's usage during the runs; the 10 runs give a range, not one number.
- The reserve's meaning is inferred from mount options; TR4 may document it, or it stays inferred.
- The scratch folder's size depends on what this session has done; the number is a fact of one session, not a budget.
