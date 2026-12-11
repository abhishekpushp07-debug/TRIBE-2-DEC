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
echo '$ 10 runs, tab-separated: run, Avail before, after a 256 MiB write with fsync, after the delete, drop (bytes); in KiB, each read by name: usage, total_rss, total_cache, total_inactive_file, working set (usage minus total_inactive_file), peak; MemAvailable kB'
for i in $(seq 10); do
  sync; a=$(df -B1 --output=avail / | tail -1)
  dd if=/dev/zero of="$S/probe" bs=1M count=256 conv=fsync status=none; sync; b=$(df -B1 --output=avail / | tail -1)
  rm "$S/probe"; sync; c=$(df -B1 --output=avail / | tail -1)
  u=$(cat "$MEM/memory.usage_in_bytes")
  read -r rss cache inact < <(awk '$1=="total_rss"{r=$2} $1=="total_cache"{c=$2} $1=="total_inactive_file"{f=$2} END{print r, c, f}' "$MEM/memory.stat")
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$i" "$a" "$b" "$c" "$((a-b))" "$((u/1024))" "$((rss/1024))" "$((cache/1024))" \
    "$((inact/1024))" "$(((u-inact)/1024))" "$(($(cat "$MEM/memory.max_usage_in_bytes")/1024))" "$(awk '/^MemAvailable/{print $2}' /proc/meminfo)"
done
echo '$ cat /proc/loadavg   # end'; cut -d' ' -f1-3 /proc/loadavg
```

The memory figures of the 10 runs are in KiB and the fields are tab-separated because `node scripts/scan-logs.mjs` reads a
10-digit byte count that starts with 6 to 9 as a phone number, and space-separated digit groups as a card number (the first run,
9840dad, had 11 such hits). Each memory field is read by its name in `memory.stat`: the block of b18f6d0 printed them in the
file's order, so its "rss" column held total_cache and its "cache" column total_rss (review F1). The output goes to `evidence/P001-A.C/resources.txt` unchanged; its first line names the commit the block ran at, as
P001-A.D's evidence does. The head's dry run of this block at bc6df97 took under a minute.

## Hygiene block (R6; before the evidence commit, on the staged files)

```bash
git diff --cached --name-only -- evidence/P001-A.C specs/P001-A.C | xargs node scripts/scan-logs.mjs
git diff --cached -U0 -- evidence/P001-A.C specs/P001-A.C | grep -nE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|/[t]mp/|/[h]ome/|[Pp][Rr][Oo][Xx][Yy]=|([0-9]{1,3}\.){3}[0-9]{1,3}' || echo clean
bash scripts/secret-scan.sh specs/P001-A.C evidence/P001-A.C
```

## What T003 writes (R4, R5)

- The table's measured cells: Avail and the reserve (Size minus Used minus Avail), the drop's median and range against
  268435456; each R2 consumer; the cgroup limit against D-157's; the headroom, the limit minus the working set (usage minus
  total_inactive_file, the pages the kernel can reclaim) at the median, with rss and cache by name (review F1). The cgroup limit
  is the budget figure (ruling C4).
- TR4, if its page is reachable; the other to-read items stay as they are.
- A simplify pass (D15, D16): lines of the spec before and after, kept for the report line.

## Review (Rule 70 as D-213 amends it; the precedent is P001-A.B's T015 to T017)

One Opus reviewer with both pairs of lenses, since there is no production diff: correctness, with a spec and fact check (every
cell, label and line cited); and evasion in normal work, with break it and reproduce (re-run the block at the start commit,
compare constants and ranges, try a leak the hygiene block misses). Findings typed and graded (Rule 72) in
`evidence/P001-A.C/review.md`; the head rules. One fix pass answers each blocker and major; then one new reviewer reads the fix
diff (the fix check), only if the fix pass ran; it reads `evidence/P001-A.C/resources.txt` in full only if the review needs it.
Minors go to a follow-up pocket. T002 is `[head-band]` (ruling C3), so no trial reader is added. T008 is a Sonnet trial job of the
kind "document edit from exact text" (Rule 33) if CRUCIAL is in the gate when C folds; the head checks the paste against T004's
exact text at the fold.

## Cost estimate per pocket (D-213; list prices; Opus unless marked)

| Task | Pocket | Estimate |
|---|---|---|
| T001 | Aim, spec, plan and tasks, with one dry run of the block | about $10 |
| T002 | `[head-band]`: run the block, hygiene, commit (ruling C3) | $1.50 |
| T003 | The note: table, to-read, simplify pass | $3 |
| T004 | Proposals: the entry, the report section and line, row C, the HANDOFF line | $2 |
| T005 | Review: one reviewer, both pairs of lenses, doc only | $4 |
| T006 | Fix pass, blockers and majors only ($0 if none) | $1.50 |
| T007 | Fix check, only after a fix pass ($0 if none) | $2.50 |
| T008 | `[hands]`: paste T004's exact text | $0.30 (Sonnet 5.5) |
| T009 | Fold the entry, gate, merge | $2 |
| T010 | `mark P001-A.C done` | $0.50 |
| | **Remaining (T002 to T010)** | **about $16.50 Opus and $0.30 Sonnet** |

The stop line is twice the remaining estimate (D-213): at $34, the head stops and re-plans. With no blocker or major, T006
and T007 cost nothing and the rest is about $12.50.

## Risks

- Other sessions' work moves Avail and the cgroup's usage during the runs; the 10 runs give a range, not one number.
- The reserve's meaning is inferred from mount options; TR4 may document it, or it stays inferred.
- The scratch folder's size depends on what this session has done; the number is a fact of one session, not a budget.
