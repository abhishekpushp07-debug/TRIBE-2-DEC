# made at 2a7ab77, edited at 0cc2cf3, d9e577d and after fd81ba5, where the guards and the net change's last commands were run again (branch pocket-D): the independent reviews of P001-A.D at ff980f5, at fb54ad2 and at 5384101, and each finding's answer, typed as D-172 (amended by D-197) and CLAUDE.md:293 say; file:line citations point at the files at 0cc2cf3. "proposals": the four texts the orchestrator merges (the register entry, the conflicts row, OA-05's line, the report section), not committed here.

## Lenses

First review, at ff980f5: spec conformance: pass-with-fixes (12). reproduce: pass-with-fixes (7). facts: pass-with-fixes (9). simplicity (owner's rules 15 and 16: D15, D16), below "simplicity": pass-with-fixes (8). break it: pass-with-fixes (6).
Second review, at fb54ad2, its findings numbered from 0: spec conformance: pass-with-fixes (5). reproduce: pass-with-fixes (4). fact check of the written document, below "fact check": pass-with-fixes (6). break it: pass-with-fixes (5).
Third review, at 5384101, its findings numbered from 0: spec conformance (2 findings), reproduce (2); facts and break it did not run.
Planted defects: none in code, since a doc pocket has none; R6's grep runs below on the files and on a planted copy, and every guarding check on a planted failure.

## First review's findings

| lens | # | severity | type | resolution | commit |
|---|---|---|---|---|---|
| spec conformance | 1 | blocker | breaks | R6 (D-177; CLAUDE.md:112-114, :291): the report line gives the simplify pass's numbers and the reworks' apart, the summary each step's lines and D-NEW-1's words with their commits, and the cuts weighed and not made; numbers below (corrected after the second review's spec conformance 0) | proposals, fb54ad2, 5a175cb |
| spec conformance | 2 | blocker | breaks | R6 (CLAUDE.md:370, :398): the key count is a command's output (postgres.txt:16-17); the summed 16.16 bytes and their comparison are gone; each MB figure is a line apt printed | 68d02de, proposals |
| spec conformance | 3 | blocker | breaks | R6 (CLAUDE.md:398): the summary names `evidence/P001-A.D/postgres.txt`, `suite.txt` and `review.md` | proposals |
| spec conformance | 4 | major | new requirement | accepted under CLAUDE.md:27: R5 asks for the conflicts row; C-NEW-1 sets P001.md:35, V-20 and D-132 against D-NEW-1 (CLAUDE.md wins; V-20's own rule, match the production major, stays); D-NEW-1's Status names it | 6475a17, proposals |
| spec conformance | 5 | minor | new requirement | accepted under R6, which needs a check that can fail: R6 names greps for UUIDs, scratch paths, proxy settings and IP addresses in the staged files; run below, also on a planted copy | 6475a17, fb54ad2 |
| spec conformance | 6 | minor | cut | the four one-line checks the finding gives replace both blocks, compared by `diff` (postgres.txt:31-36, :154-158) | 68d02de |
| spec conformance | 7 | minor | cut | apt resolves the install set (postgres.txt:83-108); the awk and sed derivation is gone | 68d02de |
| spec conformance | 8 | minor | cut | skip scan moved to "Not now" | proposals |
| spec conformance | 9 | minor | cut | OA-05's line names 18, chosen by name, with no edition, size or limits (R's) | proposals |
| spec conformance | 10 | minor | cut | the Data dir line is gone; R2's facts stay in postgres.txt:22-29 | proposals |
| spec conformance | 11 | nit | cut | "(E's R8)" is gone, with the refusal detail it cited | proposals |
| spec conformance | 12 | nit | cut | E's script runs the image's setup script, which writes `Types: deb` (postgres.txt:67-72) | 68d02de, proposals |
| reproduce | 1 | minor | breaks | R1, R3 and How success is measured: no hand fetches; apt checks each index against its signed InRelease and each .deb against its index, keeping only files that pass; the run stops at the first non-zero exit | 68d02de |
| reproduce | 2 | minor | breaks | R6 (D8, CLAUDE.md:89, :395): `suite.txt` runs the harness at 5f2fd50 and 68d02de and compares by name; the summary gives both | eed94c2, proposals |
| reproduce | 3 | minor | breaks | R6: as spec conformance 3 | proposals |
| reproduce | 4 | minor | breaks | R6 (D-177): the Data dir line is gone; the section is a heading, a 5-line summary and the report line | proposals |
| reproduce | 5 | minor | cut | the byte comparison is gone, and R1 no longer asks for package sizes | 6475a17, 68d02de, proposals |
| reproduce | 6 | minor | cut | the summed download time and the universe figure are gone; three runs give the bytes, and their times follow apt's fetch rate, not the load (second review, reproduce 0) | 68d02de, cd870d7, proposals |
| reproduce | 7 | nit | breaks | R3: `sources.list` and every file in `sources.list.d` are hashed before and after (postgres.txt:31-36, :154-158) | 68d02de |
| facts | 1 | blocker | breaks | R6: as spec conformance 3 | proposals |
| facts | 2 | major | breaks | R4: the comparison and "saves only" are gone; postgres.txt:83-108 and :145-152 show the JIT package only recommended, 48.9 MB with it [measured], and `llvmjit.so` in 16, not in 18; D-NEW-1 says the session's 18 has no JIT, and why (JIT's documentation) | 68d02de, proposals |
| facts | 3 | minor | breaks | R6 (register :6): the Data dir line is gone | proposals |
| facts | 4 | minor | breaks | R4: skip scan moved to "Not now" | proposals |
| facts | 5 | minor | breaks | R4 (CLAUDE.md:437-440): "(E's R8)" is gone | proposals |
| facts | 6 | nit | cut | as spec conformance 12 | 68d02de, proposals |
| facts | 7 | nit | cut | section 4 is gone; the texts are four, as plan.md:3 says, the conflicts row being spec conformance 4's | 6475a17, proposals |
| facts | 8 | nit | breaks | R6 (register :6): "from other sessions" is gone; the entry gives the load read during the run | proposals |
| facts | 9 | nit | breaks | R6 (CLAUDE.md:437): spec.md:3 and :57 cite D-167 | 6475a17 |
| simplicity | 1 | blocker | breaks | R6: as spec conformance 1, and R6 cites D-177; the Data dir line is cut, not moved, since its place was not measured (facts 3) and is E's | 6475a17, proposals |
| simplicity | 2 | major | cut | R3 uses apt with its paths in new empty scratch folders; the hand fetches, gpgv, sha256sum and awk parsers are gone; the cost per new container is measured over three runs | 6475a17, 68d02de |
| simplicity | 3 | major | cut | E's script is the image's `apt.postgresql.org.sh -y` and one `apt-get install`; each run used that script, unchanged since install, its key checked (postgres.txt:38-41) | 68d02de, proposals |
| simplicity | 4 | major | cut | D-NEW-1 went from 1,282 to 1,040 words in that rework (fb54ad2; below): the cut entry, plus what other findings need: JIT (facts 2), each package's licence (break it 3), the conflict (spec conformance 4), three runs (reproduce 6) | proposals |
| simplicity | 5 | minor | cut | as spec conformance 9 | proposals |
| simplicity | 6 | minor | cut | the bytes clause is gone; Minors ends "it would save the PGDG source and its checks, and keep JIT [inferred]", since "saves only" was false (facts 2) | proposals |
| simplicity | 7 | nit | cut | as facts 7 | 6475a17, proposals |
| simplicity | 8 | nit | cut | R1 to R3 say what is established, not the commands; plan.md's run note is one line; R1's package rows no longer recur in R3's checks | 6475a17, 68d02de |
| break it | 1 | blocker | breaks | R1, R3 and How success is measured: as reproduce 1; the extraction and `postgres --version` run only after apt's checks, joined by `&&` (postgres.txt:141) | 68d02de |
| break it | 2 | blocker | breaks | R4 (CLAUDE.md:437-438): as facts 2; three runs measure the bytes, and D-NEW-1 infers a real install's time from them, the extraction and the maintainer scripts (second review, spec conformance 1) | 68d02de, cd870d7, proposals |
| break it | 3 | blocker | breaks | R4 (CLAUDE.md:61, :437-438): each package's licence, read from its copyright file (postgres.txt:131-138), is named in D-NEW-1; all allow use, commercial use included [inferred] | 68d02de, proposals |
| break it | 4 | blocker | breaks | R6: as spec conformance 3; summary line 1 names D-NEW-1 for the dates | proposals |
| break it | 5 | minor | cut | as spec conformance 9 | proposals |
| break it | 6 | nit | cut | as spec conformance 12 | 68d02de, proposals |

## Second review's findings

| lens | index | severity | type | resolution | commit |
|---|---|---|---|---|---|
| spec conformance | 0 | major | breaks | R6 (CLAUDE.md:291, :293; D-177): the report line gives "simplify 379 to 415 lines; reworks -135, +83 to 363 (builder files 242)"; the summary gives the simplify pass (379 lines at 323995b, 415 at abcc3ae; D-NEW-1 1,562 words before it, 1,282 at ff980f5) and each rework's net change over the files its shortstat covers, -135 lines, then +83, 415 to 363, with the four builder files (242 at fb54ad2, 245 at 2a7ab77) and D-NEW-1 (1,040 and 1,107 words) named as such (corrected after the third review's spec conformance 0), as R6 now asks; the first review's spec conformance 1 row is corrected; every number below names its step and commit | 20b039f, 5a175cb, proposals |
| spec conformance | 1 | major | breaks | R4: D-NEW-1's Cost of 18 gives a real install's time, the setup script and download plus about 1 to 3 s to unpack and configure: about 13 to 51 s [inferred from postgres.txt:51-66, the 0.472 s extraction at :143 and the maintainer scripts at :120-129], the time following apt's fetch rate, which varies between runs; the first review's break it 2 row is corrected | cd870d7, 5a175cb, proposals |
| spec conformance | 2 | minor | breaks | How success is measured (CLAUDE.md:437-440): the parenthetical is cut, so no sentence gives the load as the times' cause | 20b039f |
| spec conformance | 3 | minor | breaks | D8 (CLAUDE.md:89; D-168): suite.txt:116 gives each failing name's pocket, from plan/progress.csv, the register and reports/P001-A.md at tribe 479408d: P005-A.U for "X planted failures ..." (D-175 drops planted.mjs and its test), "not known yet" for the other five (CLAUDE.md:440); the summary says the same | 2a7ab77, proposals |
| spec conformance | 4 | minor | breaks | R5: placements by text only: OA-05's line is named by its own text, the register entry goes at the end, the conflicts row at the end of the table, the report section at the end; no line number places a text | proposals |
| reproduce | 0 | major | breaks | How success is measured and R4 (CLAUDE.md:437-440): the load is no longer a cause (20b039f); D-NEW-1 and the summary give the bytes per new container, 36.8 and 10.2 MB [measured], the seconds only beside the rate apt printed, and a real install's time as an inference from the three runs (as spec conformance 1; the summary's tie restored after the third review's reproduce 1); R3 still records the load, as a fact beside each time, not as a cause; the first review's rows reproduce 6 and simplicity 4 are corrected | 20b039f, cd870d7, 5a175cb, proposals |
| reproduce | 1 | minor | breaks | R5: as spec conformance 4 | proposals |
| reproduce | 2 | minor | breaks | R3: the JIT install set prints postgresql-18-jit, 9962784 bytes, and libllvm19, 28737618 (postgres.txt:107-108), re-run in new empty folders; D-NEW-1 gives both | cd870d7, proposals |
| reproduce | 3 | minor | breaks | D8: as spec conformance 3 | 2a7ab77, proposals |
| fact check | 0 | minor | breaks | R5 (D-192): C-NEW-1 cites D-132 at GUIDE.md:563-567 and V-20 at GUIDE.md:706, guide lines the same on tribe, maps-fold-2 and the main checkout; the plan/maps citations, C31's included, are gone, since those two lines hold C31's facts | proposals |
| fact check | 1 | minor | breaks | R6: as spec conformance 0 | 20b039f, 5a175cb, proposals |
| fact check | 2 | minor | breaks | D8 (CLAUDE.md:89; D-168): as spec conformance 3; the comparison's inputs are in git: suite.txt:31-115 prints the passing and failing names, the same at both commits (diff exit 0) | 2a7ab77, proposals |
| fact check | 3 | minor | breaks | as spec conformance 2 | 20b039f |
| fact check | 4 | minor | breaks | R4: as spec conformance 1 | cd870d7, 5a175cb, proposals |
| fact check | 5 | minor | breaks | R5: as spec conformance 4 | proposals |
| break it | 0 | major | breaks | R3: postgres.txt:39 exits 1 unless dpkg -V runs and finds 0 changed postgresql-common files (the third review's reproduce 0) and the keyring holds only B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8, before the setup script runs (:51); below, every check that guards a later step stops the run on a planted failure, this one on five; R3 says so of every such check (0cc2cf3) | cd870d7, 5a175cb, 0cc2cf3, fd81ba5 |
| break it | 1 | major | breaks | How success is measured and R6 (D8): suite.txt:1 says the run stops at the first non-zero exit; :3 stops it unless git status runs and finds this checkout clean (the third review's reproduce 0); :6 runs the harness at 5f2fd50 in a new detached worktree under <scratch> and removes it, so this checkout never changes | 2a7ab77, 5a175cb, fd81ba5 |
| break it | 2 | minor | breaks | R5: as spec conformance 4 | proposals |
| break it | 3 | minor | breaks | R6: the grep takes `[_:.]prox[y]` and bounds an address by `(^\|[ =/@("])` and `([ /:)"]\|$)`; the planted copy adds apt's `Acquire::http::Prox[y]`, git's `http.prox[y]`, curl's "Connected to host (IP) port N" and a quoted "IP:port": 8 of 8 planted lines counted, 0 in the pocket's files and the proposals (below) | 5a175cb |
| break it | 4 | minor | breaks | D8: as spec conformance 3 | 2a7ab77, proposals |

## Third review's findings

| lens | index | severity | type | resolution | commit |
|---|---|---|---|---|---|
| spec conformance | 0 | major | breaks | R6 (CLAUDE.md:293): each rework's net change over all the files its shortstat covers: -135 lines, then +83 (+80 of them suite.txt's name lists), 415 to 363 (run again at fd81ba5, below); the four builder files' 242 and 245 are named as such in the same sentence; the report line gives "reworks -135, +83 to 363 (builder files 242)"; the summary and the second review's spec conformance 0 row are corrected | 845bf53, proposals |
| spec conformance | 1 | minor | breaks | R4 and R6 (CLAUDE.md:437-438): ", both from PGDG" is cut from D-NEW-1's GitHub line, since neither readme names a source and nothing in Options, Choice or Reason relies on it | proposals |
| reproduce | 0 | minor | breaks | R3: postgres.txt:39 writes dpkg -V's output to a file and counts only after dpkg -V exits 0; suite.txt:3 counts only after git status exits 0; both run again, with the same output, their files' first lines saying so; below, each stops when its command fails (exit 1) and passes on the real system and a clean checkout, and :51 stops when the install-set query fails (exit 100); the second review's break it 0 and 1 rows are corrected | fd81ba5, 845bf53 |
| reproduce | 1 | minor | breaks | CLAUDE.md:437-440: summary line 2 reads "a real install about 13 to 51 s in the three committed runs, as apt's fetch rate varies [inferred from these runs]", as D-NEW-1 says; the second review's reproduce 0 row is corrected | 845bf53, proposals |

## Net change and R6's checks

Run once each by `bash -o pipefail -c` from the repository root, in this order; the run stops at the first command that exits non-zero, and each planted failure prints its exit code; the scratch folder's path is written <scratch>. The four files the builder committed (spec, plan, tasks, postgres.txt) at 323995b (built), abcc3ae (the simplify pass, T004, done), ff980f5 (first review), fb54ad2 (first rework) and 2a7ab77 (this rework, before this file); each rework's net change in lines (CLAUDE.md:293), ff980f5 to eed94c2 and fb54ad2 to 2a7ab77; D-NEW-1's words before the simplify pass, at ff980f5, at fb54ad2 and now; R6's checks on this pocket's files and the proposals; the same grep on a copy with eight planted lines: a scratch path, an address, a UUID, a proxy variable, apt's and git's proxy settings, curl's connect line and a quoted address with its port.
$ for c in 323995b abcc3ae ff980f5 fb54ad2 2a7ab77; do echo "$c $(for f in specs/P001-A.D/spec.md specs/P001-A.D/plan.md specs/P001-A.D/tasks.md evidence/P001-A.D/postgres.txt; do git show $c:$f; done | LC_ALL=C wc -lw)"; done
323995b     379    2870
abcc3ae     415    3184
ff980f5     415    3185
fb54ad2     242    2283
2a7ab77     245    2345
$ git diff --shortstat ff980f5 eed94c2 -- specs/P001-A.D evidence/P001-A.D; git diff --shortstat fb54ad2 2a7ab77 -- specs/P001-A.D evidence/P001-A.D
 5 files changed, 190 insertions(+), 325 deletions(-)
 4 files changed, 134 insertions(+), 51 deletions(-)
$ cd <scratch> && for f in proposals.before-simplify.md proposals.ff980f5.md proposals.fb54ad2.md proposals.md; do echo "$f $(awk '/^## D-NEW-1/{f=1} /^## 2\./{f=0} f' $f | LC_ALL=C wc -w)"; done
proposals.before-simplify.md 1562
proposals.ff980f5.md 1282
proposals.fb54ad2.md 1040
proposals.md 1107
$ PATH=/opt/node24/bin:$PATH node scripts/scan-logs.mjs specs/P001-A.D/*.md evidence/P001-A.D/*.txt <scratch>/proposals.md
{"logs_clean":true,"hits":[],"total":0,"skipped":[]}
$ grep -c -i -E '/tm[p]/|scratchpa[d]|[_:.]prox[y]|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|(^|[ =/@("])([0-9]{1,3}\.){3}[0-9]{1,3}(:[0-9]+)?([ /:)"]|$)' specs/P001-A.D/*.md evidence/P001-A.D/*.txt <scratch>/proposals.md; echo "exit $?"
specs/P001-A.D/plan.md:0
specs/P001-A.D/spec.md:0
specs/P001-A.D/tasks.md:0
evidence/P001-A.D/postgres.txt:0
evidence/P001-A.D/suite.txt:0
<scratch>/proposals.md:0
exit 1
$ mkdir <scratch>/plant3 && cp evidence/P001-A.D/postgres.txt <scratch>/plant3/ && printf ' /tm%s/x\n 10.0.0.%d:3128\n %08d-abcd-abcd-abcd-abcdabcdabcd\n http_prox%s=x\nAcquire::http::Prox%s "http://egress.example:8080";\nhttp.prox%s=http://egress.example:8080\n* Connected to egress.example (192.0.2.%d) port 8080\n{"prox%s":"192.0.2.%d:8080"}\n' p 1 0 y y y 7 y 7 >> <scratch>/plant3/postgres.txt && grep -c -i -E '/tm[p]/|scratchpa[d]|[_:.]prox[y]|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|(^|[ =/@("])([0-9]{1,3}\.){3}[0-9]{1,3}(:[0-9]+)?([ /:)"]|$)' <scratch>/plant3/postgres.txt
8
Run again at fd81ba5 (the third review's spec conformance 0): the files the shortstats cover (the four builder files and suite.txt) at each step's commits, the second rework's change per file, and R6's checks on the files and the proposals as they now are.
$ for c in ff980f5 eed94c2 fb54ad2 2a7ab77 5384101 fd81ba5; do echo "$c $(git ls-tree -r --name-only $c -- specs/P001-A.D evidence/P001-A.D/postgres.txt evidence/P001-A.D/suite.txt | while read f; do git show $c:$f; done | wc -l)"; done; git diff --numstat fb54ad2 2a7ab77 -- specs/P001-A.D evidence/P001-A.D
ff980f5 415
eed94c2 280
fb54ad2 280
2a7ab77 363
5384101 363
fd81ba5 363
30	28	evidence/P001-A.D/postgres.txt
95	15	evidence/P001-A.D/suite.txt
1	0	specs/P001-A.D/plan.md
8	8	specs/P001-A.D/spec.md
$ PATH=/opt/node24/bin:$PATH node scripts/scan-logs.mjs specs/P001-A.D/*.md evidence/P001-A.D/*.txt <scratch>/proposals.md
{"logs_clean":true,"hits":[],"total":0,"skipped":[]}
$ grep -c -i -E '/tm[p]/|scratchpa[d]|[_:.]prox[y]|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|(^|[ =/@("])([0-9]{1,3}\.){3}[0-9]{1,3}(:[0-9]+)?([ /:)"]|$)' specs/P001-A.D/*.md evidence/P001-A.D/*.txt <scratch>/proposals.md; echo "exit $?"
specs/P001-A.D/plan.md:0
specs/P001-A.D/spec.md:0
specs/P001-A.D/tasks.md:0
evidence/P001-A.D/postgres.txt:0
evidence/P001-A.D/suite.txt:0
<scratch>/proposals.md:0
exit 1

## Guards: each check stops the run when it fails

Every check in the evidence that guards a later step, run as committed (read from its file with sed) on a planted failure; a non-zero exit stops the run (postgres.txt:1, suite.txt:1). Before and after, the four system lines of postgres.txt:32 and :155.
- postgres.txt:39, before the setup script runs as root (:51): dpkg -V fails, a changed postgresql-common file, the gpg folder already there, no keyring, another key, extra keys; the real check passes.
- postgres.txt:47, new empty apt folders for the runs (:51): apt1 already there.
- postgres.txt:51, the setup script's `apt-get update`, whose signature checks guard the download: the script with another key.
- postgres.txt:51, the download, whose hash checks guard the extraction and `postgres --version` (:141): a wrong hash for liburing2 in the index; the query for the install set fails.
- postgres.txt:111, new folders for the maintainer-script reads (:118, :120) and the extraction (:141): ctl already there.
- suite.txt:3, a clean checkout for the harness at the evidence commit (:15): git status fails, an untracked file; a clean checkout passes.
- suite.txt:6, new folders for the harness at 5f2fd50: tmp already there, base already there.
$ d=<scratch>/guard4 && mkdir $d && bash -o pipefail -c "$(sed -n '32s/^\$ //p' evidence/P001-A.D/postgres.txt | sed "s#<scr[a]tch>#$d#g")"
b5a5d3c37ba3b000c446815217f23e7c34da3f32ffc6c2863a4587f1829291df  -
fbd604ed453c9493f6e95a0b1741c1da20015a2920329009dff6099c922365fc  -
auxfiles partial
638b3741221fa2fe5afb8f7b0fc61c65f62e3efab566005e63b88e99e49e4a96  -
$ d=<scratch>/guard4/g1 && mkdir $d $d/bin $d/fail && printf '#!/bin/sh\necho "??5??????   /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh"\n' > $d/bin/dpkg && printf '#!/bin/sh\necho "dpkg: error: planted failure" >&2\nexit 2\n' > $d/fail/dpkg && chmod +x $d/bin/dpkg $d/fail/dpkg && k=/usr/share/postgresql-common/pgdg/apt.postgresql.org.gpg && u=/usr/share/keyrings/ubuntu-archive-keyring.gpg && cat $k $u > $d/extra.gpg && l=$(sed -n '39s/^\$ //p' evidence/P001-A.D/postgres.txt) && for p in real dpkg-fails changed-file gpg-folder-there no-keyring other-key extra-keys; do mkdir $d/$p && P=$PATH && K=$k && case $p in real) ;; dpkg-fails) P=$d/fail:$PATH;; changed-file) P=$d/bin:$PATH;; gpg-folder-there) mkdir $d/$p/gpg;; no-keyring) K=$d/none.gpg;; other-key) K=$u;; extra-keys) K=$d/extra.gpg;; esac && PATH=$P bash -o pipefail -c "$(printf '%s' "$l" | sed "s#<scr[a]tch>#$d/$p#g; s#$k#$K#")"; echo "$p: exit $?"; done
postgresql-common files changed since install: 0
B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8
real: exit 0
dpkg: error: planted failure
postgresql-common files changed since install: 
dpkg-fails: exit 1
postgresql-common files changed since install: 1
changed-file: exit 1
postgresql-common files changed since install: 0
mkdir: cannot create directory '<scratch>/guard4/g1/gpg-folder-there/gpg': File exists
gpg-folder-there: exit 1
postgresql-common files changed since install: 0
no-keyring: exit 1
postgresql-common files changed since install: 0
other-key: exit 1
postgresql-common files changed since install: 0
extra-keys: exit 1
$ d=<scratch>/guard4/g2 && mkdir $d $d/apt1 && bash -o pipefail -c "$(sed -n '47s/^\$ //p' evidence/P001-A.D/postgres.txt | sed "s#<scr[a]tch>#$d#g")"; echo "apt1 already there: exit $?"
mkdir: cannot create directory '<scratch>/guard4/g2/apt1': File exists
apt1 already there: exit 1
$ d=<scratch>/guard4/g3 && mkdir $d && bash -o pipefail -c "$(sed -n '47s/^\$ //p' evidence/P001-A.D/postgres.txt | sed "s#<scr[a]tch>#$d#g")" > /dev/null && sed 's#^KEYRING="/usr/share/postgresql-common/pgdg/apt.postgresql.org.gpg"$#KEYRING="/usr/share/keyrings/ubuntu-archive-keyring.gpg"#' /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh > $d/pgdg.sh && chmod +x $d/pgdg.sh && diff /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh $d/pgdg.sh; bash -o pipefail -c "$(sed -n '51s/^\$ //p' evidence/P001-A.D/postgres.txt | sed "s#<scr[a]tch>#$d#g; s#/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh#$d/pgdg.sh#")"; echo "the setup script with another key: exit $?"
135c135
< KEYRING="/usr/share/postgresql-common/pgdg/apt.postgresql.org.gpg"
---
> KEYRING="/usr/share/keyrings/ubuntu-archive-keyring.gpg"
0.14 0.27 0.55 1/354 30555
Err:5 https://apt.postgresql.org/pub/repos/apt noble-pgdg InRelease
W: GPG error: https://apt.postgresql.org/pub/repos/apt noble-pgdg InRelease: The following signatures couldn't be verified because the public key is not available: NO_PUBKEY 7FCC7D46ACCC4CF8
E: The repository 'https://apt.postgresql.org/pub/repos/apt noble-pgdg InRelease' is not signed.
run 1, setup script: 10.043 s
the setup script with another key: exit 100
$ d=<scratch>/guard4/g4 && mkdir $d && bash -o pipefail -c "$(sed -n '47s/^\$ //p' evidence/P001-A.D/postgres.txt | sed "s#<scr[a]tch>#$d#g")" > /dev/null && l=$(sed -n '51s/^\$ //p' evidence/P001-A.D/postgres.txt | sed "s#<scr[a]tch>#$d#g; s/^for i in 1 2 3; do //; s/; done$//") && bash -o pipefail -c "i=1; ${l%%; cd *}" && f=$(ls $d/apt1/state/lists/*_noble_main_binary-amd64_Packages.lz4) && /usr/lib/apt/apt-helper cat-file $f | sed '/^Package: liburing2$/,/^$/s/^SHA256: .*/SHA256: 0000000000000000000000000000000000000000000000000000000000000000/' > ${f%.lz4} && rm $f && bash -o pipefail -c "i=1; ${l%%; cat *}; cd ${l#*; cd }"; echo "a wrong hash for liburing2 in the index: exit $?"
0.12 0.26 0.55 1/336 31205
Fetched 36.8 MB in 9s (3985 kB/s)
run 1, setup script: 10.542 s
Err:1 http://archive.ubuntu.com/ubuntu noble/main amd64 liburing2 amd64 2.5-1build1
Fetched 10.2 MB in 1s (20.0 MB/s)
E: Failed to fetch http://archive.ubuntu.com/ubuntu/pool/main/libu/liburing/liburing2_2.5-1build1_amd64.deb  Hash Sum mismatch
run 1, download: 2.197 s
a wrong hash for liburing2 in the index: exit 100
$ d=<scratch>/guard4/g5 && mkdir -p $d/apt1/ctl && bash -o pipefail -c "$(sed -n '111s/^\$ //p' evidence/P001-A.D/postgres.txt | sed "s#<scr[a]tch>#$d#g")"; echo "ctl already there: exit $?"
mkdir: cannot create directory 'ctl': File exists
ctl already there: exit 1
$ d=<scratch>/guard4/g6 && mkdir -p $d/bin && bash -o pipefail -c "$(sed -n '47s/^\$ //p' evidence/P001-A.D/postgres.txt | sed "s#<scr[a]tch>#$d#g")" > /dev/null && printf '#!/bin/sh\n[ "$1" = install ] && { echo "E: planted failure" >&2; exit 100; }\nexec /usr/bin/apt-get "$@"\n' > $d/bin/apt-get && chmod +x $d/bin/apt-get && l=$(sed -n '51s/^\$ //p' evidence/P001-A.D/postgres.txt | sed "s#<scr[a]tch>#$d#g; s/^for i in 1 2 3; do //; s/; done$//") && PATH=$d/bin:$PATH bash -o pipefail -c "i=1; ${l%%; cat *}; cd ${l#*; cd }"; echo "the install-set query fails: exit $?"
E: planted failure
E: Handler silently failed
run 1, download: 0.023 s
the install-set query fails: exit 100
$ d=<scratch>/guard4/s1 && git worktree add -q --detach $d fd81ba5 && mkdir $d.bin && printf '#!/bin/sh\n[ "$1" = status ] && { echo "fatal: planted failure" >&2; exit 128; }\nexec /usr/bin/git "$@"\n' > $d.bin/git && chmod +x $d.bin/git && l=$(sed -n '3s/^\$ //p' evidence/P001-A.D/suite.txt) && (cd $d && bash -o pipefail -c "$l"; echo "clean: exit $?"; PATH=$d.bin:$PATH bash -o pipefail -c "$l"; echo "git status fails: exit $?"; touch planted && bash -o pipefail -c "$l"; echo "an untracked file: exit $?"); git worktree remove --force $d
changed files in this checkout: 0
fd81ba5
clean: exit 0
fatal: planted failure
changed files in this checkout: 
git status fails: exit 1
changed files in this checkout: 1
an untracked file: exit 1
$ d=<scratch>/guard4/s2 && mkdir -p $d/tmp $d/x/base && touch $d/x/base/f && for p in tmp-there base-there; do case $p in tmp-there) e=$d;; base-there) e=$d/x;; esac; bash -o pipefail -c "$(sed -n '6s/^\$ //p' evidence/P001-A.D/suite.txt | sed "s#<scr[a]tch>#$e#g")"; echo "$p: exit $?"; done
0.17 0.26 0.54 2/334 32303
mkdir: cannot create directory '<scratch>/guard4/s2/tmp': File exists
tmp-there: exit 1
0.17 0.26 0.54 2/334 32312
fatal: '<scratch>/guard4/s2/x/base' already exists
base-there: exit 128
$ bash -o pipefail -c "$(sed -n '155s/^\$ //p' evidence/P001-A.D/postgres.txt | sed "s#<scr[a]tch>#<scratch>/guard4#g")"
the same as before
2026-12-09 17:13 UTC
0.17 0.26 0.54 2/331 32336

## Fourth review (9 Dec, at 325b6a7): 1 major, 12 minor, answered by the orchestrator

The before and after system lines (postgres.txt:32 and :155) put their producers inside pipes, so a failing producer would hash empty input. The committed run did not: no hash in the file is the hash of empty input, and the four lines after :32 are not empty.
$ grep -c e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 evidence/P001-A.D/postgres.txt
0
$ sed -n '33,36p' evidence/P001-A.D/postgres.txt | grep -c '^$'
0

Lines over every committed file of the pocket (specs/P001-A.D and evidence/P001-A.D), by `git show <commit>:<file> | wc -l` summed: the spec, plan, tasks and evidence 415 at ff980f5, 280 at eed94c2, 363 at 2a7ab77, 363 at 325b6a7; review.md 0, 78 at fb54ad2, 177 at 5384101, 226 at 325b6a7; all files 415, 358, 441, 540, 589.

| Lens | Finding | Type | Answer |
|---|---|---|---|
| spec a 0 (major) | the reports stop at 2a7ab77 and leave out review.md | breaks R6 (CLAUDE.md:293) | every step and every committed file is counted above; the report section and line count every step and every committed file, to the last commit |
| spec a 1, spec b 1, reproduce a 0, reproduce b 0, facts a 0, facts b 0, break a 0, break b 0 | 'builder files 242' beside 363 | breaks R6 | the builder files are 242 at fb54ad2 and 245 since; the report line no longer pairs them with 363 |
| spec b 0 | the before and after lines can hash empty input unseen | left as is, said plainly | the check's producers can still fail unseen; it is not changed because the committed run's hashes are real (the two checks above), and any re-run must repeat those two checks |
| reproduce b 1 | D-NEW-1's growth to 1,112 words is not recorded | breaks R6 | the report section gives D-NEW-1's words by the saved copy each count is made from, to the current text |
| break a 1 | first lines name 5384101 for lines committed in fd81ba5 | breaks D-170 | both first lines name fd81ba5 as where the guard line was committed |
| break b 1 | postgres.txt:23 names the checkout's folder | refuted | no written rule masks it (the rules mask the scratch root, UUIDs, hostnames and the network set-up), and tribe's A logs already print it |
