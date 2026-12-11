# P001-A.C · Resource budget: the limits where work runs

Phase P001-A (Build), pocket C, a doc pocket (D-167): no code, no tests. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:30-33`.
Changes a screen: no. Version 1, 11 Dec 2026, with the head's rulings C1 to C5 of the same day.

## Restatement

The guide asks to measure free disk on `/app` ("6.4 GB at the start"), RAM and CPU, to set budgets for node_modules, the
PostgreSQL data dir and the media scratch space, and to record the decision (P001.md:31-33). It was written for an Emergent pod.
Today there is no pod (D-157, register :39; D-190, :619): work runs in a cloud session container, later in GitHub Actions for
CI, and on DigitalOcean once the owner follows OA-08 (OWNER-ACTIONS.md:76-82; nothing is deployed until then). Video bytes go
from the phone to Mux, which converts them; images and files go by presigned direct upload to one object store; media never
passes through the API (docs/CLAUDE-DETAIL.md:262; D-188, register :595; K, L and M retired by D-195, :702).

So C measures what can be measured honestly in this container, says for each budget and each place whether a budget is needed
now, which later pocket reads or enforces it, or why it is retired, and records the decision. It sets no number that nothing
checks (D15, D16). It changes no code.

**A person can:** see how much disk and memory a new heavy job really has in a session, and which number to read (the head);
know which pocket reads each later place's size before it is needed (the builders of E, F, R, V, P002 and P006); re-run every
measured fact (a reviewer).

## Measured (`evidence/P001-A.C/resources.txt`: the plan's block at b3b1fea, 2026-12-11T23:10Z, 4 CPUs, load 1.40 to 1.45)

- **Disk [measured]:** ext4 mounted with `resv_strict,resuid=65534,resgid=65534`; Size 270553174016 bytes, Used 45230563328,
  Avail 28579958784 (26.62 GiB). Size minus Used minus Avail is 196742651904 bytes (183.23 GiB), held back for one other user
  and not writable here [inferred from the options]. 10 writes of 268435456 bytes: Avail fell by 268083200 to 268603392, median
  268261376, so within 352256 bytes of what was written. Avail is the session's free disk; Size misleads (ruling C2).
- **Per consumer [measured]:** the working tree 82068166 bytes; the git directory 69550633; every node_modules of `npm ci`
  78450597 in 7959 files (2.77 s, one run, the npm cache already there); the scratch folder 15364000153 (14.31 GiB, the largest:
  54% of Avail); the Gradle home 2378945881; the Android SDK 759592614; the npm cache 511468519. PostgreSQL: only 16 in
  `/usr/lib/postgresql`, and no `.pgdata`.
- **Memory and CPU [measured]:** MemTotal 16473332 kB. The own memory cgroup's limit is 14338387968 bytes (13.35 GiB), 40960
  bytes below D-157's 14338428928, stated, not corrected (ruling C4); it is the budget figure. In 10 samples, each field read by
  name: usage 7700708 to 7716116 KiB (median 7709076, 7.35 GiB); total_rss 61004 to 74568 KiB (median 64750); total_cache
  5800324 to 5800592 KiB (5.53 GiB); total_inactive_file, the pages the kernel can reclaim, 3009608 to 3009796 KiB (2.87 GiB);
  working set (usage minus total_inactive_file) 4690968 to 4706384 KiB (median 4699324, 4.48 GiB); peak 8687856 KiB (8.29 GiB).
  Headroom, the limit minus the working set at the median: 9303008 KiB (8.87 GiB). MemAvailable 15493536 to 15532776 kB, about
  0.90 GiB in use by that count. CPU quota -1 with period 100000: no quota.

## The budget table

| budget | session container | CI runner | DigitalOcean API instance | managed PostgreSQL |
|---|---|---|---|---|
| free disk | Avail, 26.62 GiB [measured]; no per-consumer budget | to read (TR3); first workflow pocket | to read (TR1); V and P002-A.Q | to read (TR2); R |
| node_modules | 78450597 bytes [measured]; no budget | installed per run [inferred]; TR3; P002-A.U | inside the built image [inferred]; TR1; V and P002-A.Q, first deploy P002-A.Y | none: no Node there [inferred] |
| PostgreSQL data dir | none here [measured]; E measures 18's | per-run disposable cluster [inferred]; P002-A.U, on `ubuntu-26.04` (D-201) | none: the API is stateless [documented: D-194, register :693] | the plan's storage [inferred]; TR2; R, with the monthly cost before the owner's steps |
| media scratch | retired | retired | retired: bytes never pass the API | retired |
| RAM and CPU | the cgroup limit, 13.35 GiB, 8.87 GiB above the working set at the median; 4 CPUs, no quota [measured] | to read (TR3); P006-A.1O | to read (TR1); V and P002-A.Q; P001-A.Q's PIN runs use it (D-196, :733) | to read (TR2); R |

Owners and their lines: E, F, R and V are P001-A pockets (P001.md:37, :38; report table rows R and V in `reports/P001-A.md`,
set by D-195); P002-A.Q writes the API's wiring with `.do/app.yaml` (D-220, register :1151-1153; D-190, :627-631); P002-A.U is
the CI-style run on a fresh clone (P002.md:42); P002-A.Y is the first live check (P002.md:46); P006-A.1O is the first emulator
call in CI (D-195; P006.md:34); P001-A.S runs the first release build of the Android spike (report row S, which depends on I
and C), so S's spec must carry the Gradle build's peak memory; P084 checks App Platform's and
Managed PostgreSQL's published limits before the first load test (D-194, :694).

Retired, with the decision or line that retires it:
- The 6.4 GB `/app` disk: there is no pod and no `/app` (D-157 :39, D-190 :619); R1 replaces it.
- Media scratch, every place: Mux takes the video bytes and converts them, images and files go straight to the object store
  (docs/CLAUDE-DETAIL.md:262; D-188 :595; D-195 :702 retires K, L and M). The protection moves to P001-A.N (presigned direct upload)
  and P013-A.B (the first video pocket, D-195). FFmpeg stays a fixture tool for P013 and P016, sized per test.
- Peak build memory and "how many heavy jobs share the limit" (the report table's row C): memory is measured where each process
  is built (D-195's reason for T; P001.md:38): the API's RSS in F, the Gradle build's peak in P001-A.S (review F4). C gives the headroom
  (limit minus use, R3), not a job count.

## To read (each read, with its link and read date, by the pocket named)

- **TR1.** App Platform instance sizes (vCPU, RAM) and build and image limits:
  https://docs.digitalocean.com/products/app-platform/details/pricing/ and
  https://docs.digitalocean.com/products/app-platform/details/limits/ . By V and P002-A.Q, before `.do/app.yaml` names a size.
- **TR2.** Managed PostgreSQL plan sizes (vCPU, RAM, storage) and limits:
  https://docs.digitalocean.com/products/databases/postgresql/details/pricing/ and
  https://docs.digitalocean.com/products/databases/postgresql/details/limits/ . By R, before the cost goes in OWNER-ACTIONS.md
  (docs/CLAUDE-DETAIL.md:242).
- **TR3.** GitHub-hosted standard runners (CPU, RAM, SSD, for public and for private repositories):
  https://docs.github.com/en/actions/reference/runners/github-hosted-runners . D-201 read this page for the PostgreSQL in the
  images, not for sizes. By the first pocket that writes a workflow (P002-A.U, or P006-A.1O if U is retired).
- **TR4. Read** (documented, https://code.claude.com/docs/en/claude-code-on-the-web, read 11 Dec 2026): the page states no disk,
  CPU or memory allowance for a session (the fetched page holds "disk" 0 times, and "memory" only in its scripts). The measured
  behaviour above is the record.

## Requirements

- **R1. Session disk** (`evidence/P001-A.C/resources.txt`): the root file system's type and its reserve mount options; `df` Size,
  Used and Avail; 10 runs of a 256 MiB write with fsync into a new empty scratch folder, with Avail before, after and after the
  delete. Success: 10 rows; each row's drop and its difference from 268435456 bytes; Size minus Used minus Avail computed; the note
  says which number is the session's free disk, labelled measured for the drops and inferred for the reserve's meaning.
- **R2. Disk per consumer** (same file, one run each: the working tree and node_modules are fixed by the commit; the git directory varies with worktrees
  and loose objects, and the folders in the home and scratch folders with the session's work): the working tree at the start
  commit without `.git` and node_modules; the git directory; every node_modules of `npm ci` at that commit with Node 24 (bytes,
  files and seconds; the seconds labelled one run); the session's scratch folder in all (`<scratch>`, every worktree and tool
  folder of the session); the Gradle home, the Android SDK folder and the npm cache in the home folder, read only; whether a
  PostgreSQL 18 server and a `.pgdata` folder exist. Success: each consumer has one number, and the note names the largest.
- **R3. Memory and CPU** (same file): `nproc`, `nproc --all`, MemTotal; the own memory cgroup's limit, compared with D-157's
  14338428928 bytes; the own CPU cgroup's quota and period; 10 samples of the cgroup's usage, total_rss, total_cache,
  total_inactive_file and peak, each read by name, and of MemAvailable, with the load average at the start and the end. Success:
  the 10 samples, their median and their range; the headroom, the limit minus the working set (usage minus total_inactive_file),
  at the median; cgroup paths never printed (they hold an id). The cgroup limit is the budget figure; its gap from D-157's figure
  is stated as measured, not corrected; MemAvailable and the cgroup's fields are recorded as measured (ruling C4).
- **R4. The table and the to-read list above**, filled with R1 to R3's numbers by T003, every cell measured, documented (with
  link and read date) or inferred, every retired cell with its decision and line. Success: no cell empty or unlabelled; each
  "to read" item names its page and its pocket.
- **R5. The decision** as one register entry, D-221, in the head's proposals, because P001.md:33 asks for it and the choice
  departs from P001.md:32 (per-consumer budgets; ruling C1). Options it weighs: (a) the guide's per-consumer budgets; (b) no
  per-consumer budget, the session's limits recorded as the budget and each later place read by its pocket. It names its
  evidence by file and line, and its undo. A conflicts row (C-128) is written only if a conflict is found.
- **R6. Labels and hygiene,** as P001-A.D's R6: the evidence file's first line names its commit and the commands' source
  (`specs/P001-A.C/plan.md` at that commit); each command is a `$ ` line followed by its output; no scratch path (written
  `<scratch>`), UUID, cgroup path, secret, proxy setting or IP address is committed (the plan's hygiene block finds nothing in
  the staged files). C's report section: a summary of at most 5 lines naming the evidence file and the simplify pass's numbers,
  ending "Next: E.", then one report line of at most 160 characters.

## Out of scope

Reading TR1 to TR3 (their pockets); E's bootstrap and the 18 data dir; the Android build's memory (P001-A.S); the API's memory
(F); any CI workflow or `.do/app.yaml`; cleaning the scratch folder (the head's working area, cleaned by the head as a hygiene chore; ruling C1).

## Known limit

The block is a one-off measurement for this container: its CPU cgroup match assumes `cpu` and `cpuacct` are mounted apart, as
here (review F8).

## Tests

None: a doc pocket (docs/CLAUDE-DETAIL.md section 4; D-167). Nothing here is code, so there is no red log and no defect list.

## How success is measured

A reviewer re-runs the plan's commands at the start commit and gets the same constants (CPU count, MemTotal, the cgroup limit,
the reserve options, the R2 sizes within what a newer scratch folder adds) and drops within the same range; every cell of the
table is labelled; the entry's choice and undo are explicit; the report line is ready to paste.

## Assumptions

One session, measured once: Avail, the scratch folder and the cgroup's usage change with the session's work. Documents as read
on 11 Dec 2026.
