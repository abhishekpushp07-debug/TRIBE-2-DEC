# P001-A.S · Plan

A doc pocket (D-167) and a throwaway prototype (D-195, register :722), shaped as P001-A.F's: one tool, one output, one review
file, and texts the head folds. No production code, no tests, no red log, no defect list.

| file | change |
|---|---|
| `specs/P001-A.S/spec.md`, `plan.md`, `tasks.md` | new (T001); the spec's Measured section filled by T004 |
| `evidence/P001-A.S/spike.mjs` | new in the tool commit (T002); deleted in the closing commit (T009); back with `git show` |
| `evidence/P001-A.S/spike.txt` | new: R1 to R4, the tool's output unchanged, its first line naming the tool's commit and path (T003) |
| `evidence/P001-A.S/review.md` | new: the review's typed findings and their answers (T006 to T008) |
| `<scratch>/proposals.md` (not committed) | an entry for `plan/02-decision-register.md` only if R6's test is met; S's section, report line and row S for `reports/P001-A.md`; the line for `HANDOFF.md`; the reason line for P001-A.X (T005) |

No suite run: before the fold the pocket changes only `specs/P001-A.S/` and `evidence/P001-A.S/`; nothing imports the tool, and
the reviewer checks the claim with `git diff --name-only`. Skills (rule 17, D-198): spec-kit (spec, plan and tasks first),
lean-context (one tool, its output in one file).

## The tool (T002 writes it; R1 to R5)

`evidence/P001-A.S/spike.mjs`, Node 24, no dependencies, one file. It takes one argument, a new clean worktree of the tool
commit, refuses any other worktree, a dirty tree or an uncommitted tool, makes a new run folder (the worktree's path plus
`.run`, refused if it exists) and writes everything to stdout. `--dry` makes one cold and one warm build and allows an
uncommitted tool; its output is never committed. Every part prints `/proc/loadavg` at its start and end. Its steps, in order,
each printing `$ ` and the command before the output:

1. Header: the commit and `git show <commit>:evidence/P001-A.S/spike.mjs`, UTC time, `nproc`, `df -B1` Avail of the run
   folder (under 8 GiB stops the tool: the SDK copy, a Gradle home of about 2.4 GB and the outputs [inferred from C's
   `~/.gradle` figure]), the builds' own memory cgroup (from `/proc/self/cgroup`, as C's plan.md:29; path never printed): usage, max usage,
   limit and `hierarchical_memory_limit` in KiB, and the mount root's limit; MemTotal and MemAvailable; and `java -version` with the JVM option variables
   removed from its environment, so no banner prints.
2. SDK (R4): `cp -a ~/android-sdk <sdk>`; `Pkg.Revision` of the packages the build uses; a `find -printf '%P\t%y\t%s\t%T@\n' |
   sort | sha256sum` listing of the copy and of `~/android-sdk`; `touch` the marker.
3. Project (R1): `settings.gradle.kts`, `build.gradle.kts`, `app/build.gradle.kts`, the manifest, `MainActivity.kt` and
   `UnusedProbe.kt` from the tool's own text; `gradlew`, `gradle/wrapper/`, `gradle/libs.versions.toml` and
   `gradle/verification-metadata.xml` copied from the worktree's `evidence/P001-A.I/spike-project/`; `gradle.properties` is
   I's five lines with `-Duser.home` and `-Djava.io.tmpdir` added to `org.gradle.jvmargs`, plus `kotlin.daemon.jvmargs` with
   the same two and `android.builder.sdkDownload=false`. Prints each file's path and line count.
4. Cold build (R1 to R3): `GRADLE_USER_HOME=<run>/guh` (new), `ANDROID_HOME=<sdk>`, `ANDROID_USER_HOME=<run>/android-user`,
   `GRADLE_OPTS` with the two `-D` options; `ANDROID_SDK_ROOT`, `JAVA_OPTS` and the caller's `GRADLE_OPTS` removed. `./gradlew
   --console=plain --no-build-cache :app:bundleRelease`, its log in the run folder, the sampler running (R3). Then the selected
   lines (R5), wall clock, exit code and peaks; R2's checks (`unzip -l`, `unzip -o` of `base/dex/classes*.dex`, `dexdump` piped
   to a count of the two descriptors, `mapping.txt` bytes and lines and the count of its lines naming the probe, `usage.txt`'s count of the probe removed as a whole class, `find app/build -name
   UnusedProbe.class`); R1's `keytool -printcert -jarfile` Owner line; `du -sb <run>/guh`.
5. Three warm builds: `./gradlew --console=plain clean` (exit code), then the same build and checks as step 4.
6. Stop: `./gradlew --stop`, then SIGTERM by pid to each process whose command line holds the run folder (10 s; none left).
7. R4: the `find -newer` listing of the three folders (any entry fails the run, after printing it masked); the other folders
   and `/tmp`'s names, counted and masked; both SDK listings again, each equal to step 2's.
8. Summary: one tab-separated row per build (label, wall clock, Gradle's seconds, executed, up-to-date, peak of summed `VmRSS`,
   summed last `VmHWM`), each peak's share of 9303008 KiB and of the builds' own cgroup limit, Avail at the end. On any failure the
   tool runs `./gradlew --stop`, sends SIGTERM by pid (SIGKILL after 10 s), removes the daemon run files it left outside the
   run folder and the Gradle home's `gradle.properties` (the proxy's `-D` values, mode 600, also removed in step 6), prints the exit code and the log's masked path, and exits non-zero.

## The run (T003, once, at the tool commit)

From the main checkout, as root: a new detached worktree of the tool commit at `<scratch>/s-run`, then `PATH=/opt/node24/bin:$PATH
node <scratch>/s-run/evidence/P001-A.S/spike.mjs <scratch>/s-run > <scratch>/spike.txt`; copy the file unchanged to
`evidence/P001-A.S/spike.txt`; `git worktree remove --force` the worktree and `rm -rf` its `.run` folder. Only on the head's
word, when no other heavy job (a mutation run is going on as this is written) and no other Gradle job runs here; T002's dry
run downloads too, so it waits for the same word. A run that fails a guard is fixed in a new tool commit and run again in full;
the output is never edited (R5).

## Hygiene block (R5; before each evidence commit, on the staged files)

```bash
O='specs/P001-A.S evidence/P001-A.S/spike.txt evidence/P001-A.S/review.md'   # the outputs and the spec, not the tool's source
git diff --cached --name-only -- $O | xargs node scripts/scan-logs.mjs
# java -version's three lines are left out of the next check: its version (21.0.13.1 in T002's dry run) reads as an address
git diff --cached -U0 -- $O | grep -vE '^(\+(openjdk version|OpenJDK )|@@ )' | grep -niE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|/[t]mp/|/[h]ome/|/[r]oot/|[Pp][Rr][Oo][Xx][Yy]=|proxy(Host|Port)|[Pp]icked up|([0-9A-F]{2}:){15}|([0-9]{1,3}\.){3}[0-9]{1,3}' || echo clean
bash scripts/secret-scan.sh --staged
```

## Review (Rule 70 as D-213 amends it; D-226 L3: one Opus review; the precedent is P001-A.F's T006)

One Opus reviewer with both pairs of lenses, since there is no production diff: correctness, with a spec and fact check (every
number against `spike.txt`, every label and cited line); and evasion in normal work, with break it and reproduce, on the head's
word (re-run the tool in a new worktree; in a copy, reference `UnusedProbe` from `MainActivity` and see R2 stop it, set both
`isMinifyEnabled` and `isShrinkResources` to false and see R2(a) stop it, point R4's guard at a folder the copy writes and see it fail; try a leak the
selected lines, the masks or the hygiene block miss). Findings typed and graded (Rule 72) in `evidence/P001-A.S/review.md`; the
head rules. One fix pass answers each blocker and major (a tool change is a new tool commit and a full re-run); then one new
reviewer reads the fix diff, only if the fix pass ran. At most 2 versions (D-226). Minors go to a follow-up pocket.

## The fold (T010, T011)

- Register: an entry (the next free id then) only if R6's test is met; otherwise none, and the reason line for P001-A.X.
- `reports/P001-A.md`: S's section of at most 5 lines and row S's report line of at most 160 characters (D-177); `HANDOFF.md`:
  one line. The head checks T010's paste against T005's exact text.
- The closing commit (T009) comes before the fold, so the merge brings no tool to tribe's tree. Then the gate and both checks of
  `scripts/summaries.mjs`; merge with `--no-ff`; check again. After the merge, `python3 scripts/progress.py mark P001-A.S done`.

## Cost estimate per task group (D-213, D-226; list prices; Opus unless marked)

| Group | Tasks | Estimate |
|---|---|---|
| Aim | T001 (this version) | $5 |
| Build | T002 tool and dry run $7; T003 run, hygiene, commit $2; T004 measured figures, simplify pass $2 | $11 |
| Records | T005 proposals | $1.50 |
| Review | T006 review with re-run $5; T007 fix pass $3 ($0 if no blocker or major); T008 fix check $2 ($0 if no fix pass) | $10 |
| Close | T009 closing commit and T010 paste $0.50 Sonnet 5.5 (Opus $1 if retagged); T011 fold and merge $2; T012 mark $0.50 | $2.50 and $0.50 Sonnet |
| | **Total (T001 to T012)** | **about $30 Opus and $0.50 Sonnet** |

The cap is $35, row P001-A.S's high and max in `plan/05-builders-all.csv` (low $15). The pocket stops at the cap (D-226 amends
D-213, register :1357); the head finds out why and re-plans. With no blocker or major, the total is about $25.

## Risks

- I's verification metadata was written by a build of four targets (`evidence/P001-A.I/build-times.txt:28-29`); if
  `bundleRelease` resolves an artifact it lacks, the cold build fails verification: the dry run finds it, the head rules.
- Load moves the times (printed at both ends of each part); the 200 ms sampler can miss a spike (the last `VmHWM` bounds it);
  another session's Gradle build writing the three folders would trip R4's guard, so the head confirms none runs.
