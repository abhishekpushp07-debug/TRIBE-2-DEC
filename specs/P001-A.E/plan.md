# P001-A.E · Plan (version 1)

No tables, endpoints or screens. Three shell scripts and one make line change, and two test files are new.

| file | change |
|---|---|
| `scripts/pg-install.sh` | new (R1): about 20 lines; the only installer, re-runnable |
| `scripts/pg-bootstrap.sh` | R2, R3: 18's path, no apt branch, the shared data dir and its reach check, a comment without the pod; the rest stays |
| `scripts/test-db.sh` | R5: 18's `psql`, the bootstrap's defaults, socket and port, `PGAPP_ENV` exported |
| `Makefile` | R5: the `testdb` recipe runs `scripts/pg-install.sh` first |
| `.gitignore` | `/.pgdata.lock`, the bootstrap's lock file beside the data dir (ruling R-E5) |
| `scripts/secret-scan.sh` | R6 (ruling E7): the role passwords come from the env file where the bootstrap writes it; none there is said |
| `scripts/test/pg/p001-pg-install.test.mjs` | new: E1 (stubs only) |
| `scripts/test/pg/p001-secret-scan.test.mjs` | new: E11, E12 (a copy of the scan, a planted password) |
| `scripts/test/pg/p001-pg-restart.test.mjs` | new: E2 to E10 and E13 to E15 (root, 18) |
| `specs/P001-A.E/defects/install.json`, `restart.json` | new: the planted defects |
| `evidence/redlogs/P001-A.E.r*.log` | the red logs |
| `evidence/P001-A.E/pg18.txt` | the install run, `make testdb`, the database tests on 18, `git check-ignore`, the secret scan |
| `evidence/P001-A.E/restarts.txt` | the block below: 10 runs per kind, the no-op run, the sizes |
| `evidence/P001-A.E/suite.txt`, `review.md`, `tests/` | nothing else broke; the review; the record |
| `evidence/P001-A.E.mut-install/`, `evidence/P001-A.E.mut-restart/` | the mutation runs |

The paths for `plan/crucial-paths.txt` (D-208), added by whichever lands second (ruling E1): E's fold (T012) if CRUCIAL is on
tribe by then, else CRUCIAL's T003: `scripts/pg-install.sh`, `scripts/test/pg/`, `specs/P001-A.E/defects/`, `evidence/redlogs/P001-A.E.*`,
`evidence/P001-A.E/`, `evidence/P001-A.E.mut-*/`.

## Order (tests first)
1. E1 red against no `scripts/pg-install.sh` (red log), then the script, then green.
2. The real install, once, by `bash scripts/pg-install.sh`, timed with the load average, and run again to show the no-op. Recorded
   before and after: `dpkg-query -W` (the packages that changed) and the 16 cluster's files (the command at `evidence/P001-A.D/postgres.txt:32`).
3. E2 to E8 red against today's `scripts/pg-bootstrap.sh` and `scripts/test-db.sh` (red log). The apt canary keeps today's
   `apt-get install postgresql-15` from running. Then the smallest change that turns them green.
4. Simplify pass (D15, D16), then the defect lists, each run once. The pass cut 15 lines from `scripts/pg-bootstrap.sh` in
   9fba434 (`git show 9fba434 -- scripts/pg-bootstrap.sh`; ruling E8), two blocks that acted only on clusters made before 18:
   - the pg_stat_statements upgrade (5 lines): when `postgresql.conf` lacked `shared_preload_libraries = 'pg_stat_statements'`,
     it appended that line and `pg_stat_statements.track = all` and restarted a running server (P003 S). The initdb block
     writes both lines into every cluster this bootstrap makes, so on 18 it never ran [inferred].
   - the retired role (10 lines): when the P002 role `tribe_dev` existed, it reassigned and dropped its objects in every
     database, dropped `tribe_test`, and dropped the role. No 18 cluster has that role, since only this bootstrap makes
     them [inferred].
5. The block below, `make testdb`, and the database tests, at the final code, from the main checkout.

## The measuring block (run once at the final code, as root, from the main checkout)

Each command is a `$ ` line followed by its output (D-195). The first line names the commit. The cluster lives in a new folder
under `/var/tmp`, not the main checkout's, on a free port.

```bash
B=/usr/lib/postgresql/18/bin; d=$(mktemp -d /var/tmp/p001-e-XXXXXX); chmod 755 $d; p=$(node -e 's=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
boot() { local t0=$(date +%s%N); PGDATA=$d/data PGPORT=$p bash scripts/pg-bootstrap.sh >/dev/null || echo "bootstrap failed"; echo "scale=3; ($(date +%s%N) - $t0) / 1000000000" | bc; }
sql() { runuser -u postgres -- $B/psql -h $d/data/run -p $p -U postgres -d tribe_dev -qAt -c "$1"; }
gone() { local t0=$(date +%s%N); while [ -n "$(for q in "$@"; do [ -d /proc/$q ] && echo $q; done)" ]; do sleep 0.05; done; echo "scale=3; ($(date +%s%N) - $t0) / 1000000000" | bc; }
nproc; cat /proc/loadavg
# K4, data side: 10 rebuilds from an empty folder; after the first, the size against Avail (R7)
for i in $(seq 10); do [ -f $d/data/postmaster.pid ] && runuser -u postgres -- $B/pg_ctl -D $d/data -m fast -w stop >/dev/null; rm -rf $d/data $d/.pgdata-app.env; echo "K4 run $i: $(boot) s" | tee -a $d/times; [ $i = 1 ] && du -sb $d/data && df -B1 --output=avail $d | tail -1; done
# R3: 10 runs with the server up
for i in $(seq 10); do echo "no-op run $i: $(boot) s" | tee -a $d/times; done
sql "create table e_probe(i int)"; cat /proc/loadavg
for i in $(seq 10); do sql "insert into e_probe values ($i)"; PGDATA=$d/data PGPORT=$p bash scripts/pg-bootstrap.sh stop >/dev/null; echo "K1 run $i: $(boot) s, row $(sql "select count(*) from e_probe where i=$i")" | tee -a $d/times; done
for i in $(seq 11 20); do sql "insert into e_probe values ($i)"; m=$(head -1 $d/data/postmaster.pid); kill -KILL $m; r=$(gone $m); echo "K2 run $i: $(boot) s, row $(sql "select count(*) from e_probe where i=$i"), postmaster reaped after $r s" | tee -a $d/times; done
for i in $(seq 21 30); do sql "insert into e_probe values ($i)"; m=$(head -1 $d/data/postmaster.pid); all="$m $(cat /proc/$m/task/$m/children)"; kill -STOP $all; kill -KILL $all; r=$(gone $all); echo "K3 run $i: $(boot) s, row $(sql "select count(*) from e_probe where i=$i"), $(echo $all | wc -w) processes reaped after $r s" | tee -a $d/times >/dev/null; tail -1 $d/times; done
cat /proc/loadavg; for k in K4 no-op K1 K2 K3; do grep "^$k run" $d/times | sed -E 's/^[^:]*: ([0-9.]+) s.*/\1/' | sort -n | awk -v k=$k '{a[NR]=$1} END {printf "%s: median %.3f s, max %.3f s, %d runs\n", k, (a[5]+a[6])/2, a[NR], NR}'; done
runuser -u postgres -- $B/pg_ctl -D $d/data -m fast -w stop; rm -rf $d
```

The last line of the block prints each kind's median and maximum; each loop line runs with no `set -e`. K3's tool-call check is two calls: the first
runs `bash scripts/pg-bootstrap.sh`; the next runs `runuser -u postgres -- /usr/lib/postgresql/18/bin/pg_ctl -D .pgdata status`.
Both are recorded with their times.
K2 again (ruling E6), run once in its own shell: the measuring block's first five lines, a first run, then 10 kills, each
followed at once by the bootstrap, which waits for the zombie postmaster to be reaped.

```bash
B=/usr/lib/postgresql/18/bin; d=$(mktemp -d /var/tmp/p001-e-XXXXXX); chmod 755 $d; p=$(node -e 's=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
boot() { local t0=$(date +%s%N); PGDATA=$d/data PGPORT=$p bash scripts/pg-bootstrap.sh >/dev/null || echo "bootstrap failed"; echo "scale=3; ($(date +%s%N) - $t0) / 1000000000" | bc; }
sql() { runuser -u postgres -- $B/psql -h $d/data/run -p $p -U postgres -d tribe_dev -qAt -c "$1"; }
gone() { local t0=$(date +%s%N); while [ -n "$(for q in "$@"; do [ -d /proc/$q ] && echo $q; done)" ]; do sleep 0.05; done; echo "scale=3; ($(date +%s%N) - $t0) / 1000000000" | bc; }
nproc; cat /proc/loadavg
echo "first run: $(boot) s"; sql "create table e_probe(i int)"
for i in $(seq 31 40); do sql "insert into e_probe values ($i)"; m=$(head -1 $d/data/postmaster.pid); kill -KILL $m; echo "K2 at once, run $i: $(boot) s, row $(sql "select count(*) from e_probe where i=$i")" | tee -a $d/times; done
cat /proc/loadavg; grep '^K2 at once' $d/times | sed -E 's/^[^:]*: ([0-9.]+) s.*/\1/' | sort -n | awk '{a[NR]=$1} END {printf "K2 at once: median %.3f s, max %.3f s, %d runs\n", (a[5]+a[6])/2, a[NR], NR}'
runuser -u postgres -- $B/pg_ctl -D $d/data -m fast -w stop; rm -rf $d
```

R7 after migrations: in the main checkout, after `make testdb`, `du -sb .pgdata` and `df -B1 --output=avail .`, also in
`restarts.txt`.

## Cost per pocket (D-213; Opus at list prices, estimates)

| task | tag | estimate |
|---|---|---|
| T001 spec, plan, tasks | head | $10 |
| T002 install tests and script | head | $6 |
| T003 the real install, once | head | $3 |
| T004 restart tests, red | head | $8 |
| T005 bootstrap, `test-db.sh`, `Makefile` | head | $6 |
| T006 simplify pass, defect lists, one mutation run each | head | $6 |
| T007 measuring block, `make testdb`, database tests, suite | head | $4 |
| T008 review, both pairs of lenses | overview | $10 (an uncapped Opus review cost $9 to $12, D-199) |
| T009 fix pass, if a blocker or major | head | $5 |
| T010 fix check | overview | $6 |
| T011 to T013 proposals, fold and merge, record and mark | overview | $6 |

Total about $70, or $59 with no fix pass and check. The stop switch is at twice the estimate, $140 (D-213). Wall time: the restart
file starts seven clusters (tens of seconds); the restart list's 22 defects take about 15 minutes, once.

## Fold at the merge
- Register: an entry only if a fact forces a decision; the next id is D-223 (D-221 is C's, D-222 the retired passes). D-223 records where the data dir
  lives (ruling E2): postgres cannot reach the scratch folder (`evidence/P001-A.D/postgres.txt`, R2) and `/app` does not exist, so the data dir
  is the main checkout's, shared by its worktrees. If E's measurements change nothing else, that is the only entry.
- `reports/P001-A.md`: E's section, at most 5 lines naming its evidence files (D-177), then one report line of at most 160
  characters with R4's medians and the defect counts, ending "Next: F."
- `HANDOFF.md`: the progress line. It also asks the first new container after the merge to run `make testdb` and record the time
  in `evidence/P001-A.E/new-container.txt`.

Skills (rule 17, D-198): spec-kit (spec, plan and tasks first), lean-context (bulk reads and checks in scripts),
supabase-postgres-best-practices (the server settings).
