# made at eed94c2 (branch pocket-D): the independent review of P001-A.D at ff980f5, and each finding's answer, typed as D-172 and CLAUDE.md:293 say. "proposals": the four texts the orchestrator merges (the register entry, the conflicts row, OA-05's line, the report section), not committed here.

## Lenses

spec conformance: pass-with-fixes (12). reproduce: pass-with-fixes (7). facts: pass-with-fixes (9). simplicity (owner's rules 15 and 16: D15, D16), below "simplicity": pass-with-fixes (8). break it: pass-with-fixes (6).
Planted defects: none in code, since a doc pocket has none; R6's grep is run below on the files and on a planted copy.

## Findings

| lens | # | severity | type | resolution | commit |
|---|---|---|---|---|---|
| spec conformance | 1 | blocker | breaks | R6 (D-177; CLAUDE.md:112-114, :291): the report line gives simplify 379 to 242 lines, the summary D-NEW-1's 1,562 to 1,040 words and the cuts weighed and not made; numbers below | proposals, this commit |
| spec conformance | 2 | blocker | breaks | R6 (CLAUDE.md:370, :398): the key count is a command's output (postgres.txt:16-17); the summed 16.16 bytes and their comparison are gone; each MB figure is a line apt printed | 68d02de, proposals |
| spec conformance | 3 | blocker | breaks | R6 (CLAUDE.md:398): the summary names `evidence/P001-A.D/postgres.txt`, `suite.txt` and `review.md` | proposals |
| spec conformance | 4 | major | new requirement | accepted under CLAUDE.md:27: R5 asks for the conflicts row; C-NEW-1 sets P001.md:35, V-20 and D-132 against D-NEW-1 (CLAUDE.md wins; V-20's own rule, match the production major, stays); D-NEW-1's Status names it | 6475a17, proposals |
| spec conformance | 5 | minor | new requirement | accepted under R6, which needs a check that can fail: R6 names greps for UUIDs, scratch paths, proxy settings and IP addresses in the staged files; run below, also on a planted copy | 6475a17, this commit |
| spec conformance | 6 | minor | cut | the four one-line checks the finding gives replace both blocks, compared by `diff` (postgres.txt:31-36, :152-156) | 68d02de |
| spec conformance | 7 | minor | cut | apt resolves the install set (postgres.txt:83-106); the awk and sed derivation is gone | 68d02de |
| spec conformance | 8 | minor | cut | skip scan moved to "Not now" | proposals |
| spec conformance | 9 | minor | cut | OA-05's line names 18, chosen by name, with no edition, size or limits (R's) | proposals |
| spec conformance | 10 | minor | cut | the Data dir line is gone; R2's facts stay in postgres.txt:22-29 | proposals |
| spec conformance | 11 | nit | cut | "(E's R8)" is gone, with the refusal detail it cited | proposals |
| spec conformance | 12 | nit | cut | E's script runs the image's setup script, which writes `Types: deb` (postgres.txt:66-72) | 68d02de, proposals |
| reproduce | 1 | minor | breaks | R1, R3 and How success is measured: no hand fetches; apt checks each index against its signed InRelease and each .deb against its index, keeping only files that pass; the run stops at the first non-zero exit | 68d02de |
| reproduce | 2 | minor | breaks | R6 (D8, CLAUDE.md:89, :395): `suite.txt` runs the harness at 5f2fd50 and 68d02de and compares by name; the summary gives both | eed94c2, proposals |
| reproduce | 3 | minor | breaks | R6: as spec conformance 3 | proposals |
| reproduce | 4 | minor | breaks | R6 (D-177): the Data dir line is gone; the section is a heading, a 5-line summary and the report line | proposals |
| reproduce | 5 | minor | cut | the byte comparison is gone, and R1 no longer asks for package sizes | 6475a17, 68d02de, proposals |
| reproduce | 6 | minor | cut | the summed download time and the universe figure are gone; three timed runs with their load give a range | 68d02de, proposals |
| reproduce | 7 | nit | breaks | R3: `sources.list` and every file in `sources.list.d` are hashed before and after (postgres.txt:31-36, :152-156) | 68d02de |
| facts | 1 | blocker | breaks | R6: as spec conformance 3 | proposals |
| facts | 2 | major | breaks | R4: the comparison and "saves only" are gone; postgres.txt:83-106 and :143-150 show the JIT package only recommended, 48.9 MB with it [measured], and `llvmjit.so` in 16, not in 18; D-NEW-1 says the session's 18 has no JIT, and why (JIT's documentation) | 68d02de, proposals |
| facts | 3 | minor | breaks | R6 (register :6): the Data dir line is gone | proposals |
| facts | 4 | minor | breaks | R4: skip scan moved to "Not now" | proposals |
| facts | 5 | minor | breaks | R4 (CLAUDE.md:437-440): "(E's R8)" is gone | proposals |
| facts | 6 | nit | cut | as spec conformance 12 | 68d02de, proposals |
| facts | 7 | nit | cut | section 4 is gone; the texts are four, as plan.md:3 says, the conflicts row being spec conformance 4's | 6475a17, proposals |
| facts | 8 | nit | breaks | R6 (register :6): "from other sessions" is gone; the entry gives the load read during the run | proposals |
| facts | 9 | nit | breaks | R6 (CLAUDE.md:437): spec.md:3 and :56 cite D-167 | 6475a17 |
| simplicity | 1 | blocker | breaks | R6: as spec conformance 1, and R6 cites D-177; the Data dir line is cut, not moved, since its place was not measured (facts 3) and is E's | 6475a17, proposals |
| simplicity | 2 | major | cut | R3 uses apt with its paths in new empty scratch folders; the hand fetches, gpgv, sha256sum and awk parsers are gone; the cost per new container is measured over three runs | 6475a17, 68d02de |
| simplicity | 3 | major | cut | E's script is the image's `apt.postgresql.org.sh -y` and one `apt-get install`; each run used that script, unchanged since install, its key checked (postgres.txt:38-41) | 68d02de, proposals |
| simplicity | 4 | major | cut | D-NEW-1 is 1,040 words (below): the cut entry, plus what other findings need: JIT (facts 2), each package's licence (break it 3), the conflict (spec conformance 4), three runs with their load (reproduce 6) | proposals |
| simplicity | 5 | minor | cut | as spec conformance 9 | proposals |
| simplicity | 6 | minor | cut | the bytes clause is gone; Minors ends "it would save the PGDG source and its checks, and keep JIT [inferred]", since "saves only" was false (facts 2) | proposals |
| simplicity | 7 | nit | cut | as facts 7 | 6475a17, proposals |
| simplicity | 8 | nit | cut | R1 to R3 say what is established, not the commands; plan.md's run note is one line; R1's package rows no longer recur in R3's checks | 6475a17, 68d02de |
| break it | 1 | blocker | breaks | R1, R3 and How success is measured: as reproduce 1; the extraction and `postgres --version` run only after apt's checks, joined by `&&` (postgres.txt:139) | 68d02de |
| break it | 2 | blocker | breaks | R4 (CLAUDE.md:437-438): as facts 2; the download time is the range of three runs, and the install time is inferred from the 0.478 s extraction [measured] | 68d02de, proposals |
| break it | 3 | blocker | breaks | R4 (CLAUDE.md:61, :437-438): each package's licence, read from its copyright file (postgres.txt:129-136), is named in D-NEW-1; all allow use, commercial use included [inferred] | 68d02de, proposals |
| break it | 4 | blocker | breaks | R6: as spec conformance 3; summary line 1 names D-NEW-1 for the dates | proposals |
| break it | 5 | minor | cut | as spec conformance 9 | proposals |
| break it | 6 | nit | cut | as spec conformance 12 | 68d02de, proposals |

## Net change and R6's checks

Run once each by `bash -o pipefail -c` from the repository root; the scratch folder's path is written <scratch>. The four files the builder committed, at 323995b, at ff980f5 (reviewed) and at eed94c2 (`suite.txt`, D8, and this file, D-172, are new); the rework's net change in lines (CLAUDE.md:293); D-NEW-1 before the builder's simplify pass, at ff980f5 and now; R6's checks on this pocket's files; the same grep on a copy with a scratch path, an address, a UUID and a proxy variable added.
$ for c in 323995b ff980f5 eed94c2; do echo "$c $(for f in specs/P001-A.D/spec.md specs/P001-A.D/plan.md specs/P001-A.D/tasks.md evidence/P001-A.D/postgres.txt; do git show $c:$f; done | LC_ALL=C wc -lw)"; done
323995b     379    2870
ff980f5     415    3185
eed94c2     242    2283
$ git diff --shortstat ff980f5 eed94c2 -- specs/P001-A.D evidence/P001-A.D
 5 files changed, 190 insertions(+), 325 deletions(-)
$ cd <scratch> && for f in proposals.before-simplify.md proposals.ff980f5.md proposals.md; do echo "$f $(awk '/^## D-NEW-1/{f=1} /^## 2\./{f=0} f' $f | LC_ALL=C wc -w)"; done
proposals.before-simplify.md 1562
proposals.ff980f5.md 1282
proposals.md 1040
$ PATH=/opt/node24/bin:$PATH node scripts/scan-logs.mjs specs/P001-A.D/*.md evidence/P001-A.D/*.txt
{"logs_clean":true,"hits":[],"total":0,"skipped":[]}
$ grep -c -i -E '/tm[p]/|scratchpa[d]|_prox[y]|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|(^|[ =/@])([0-9]{1,3}\.){3}[0-9]{1,3}(:[0-9]+)?([ /:]|$)' specs/P001-A.D/*.md evidence/P001-A.D/*.txt; echo "exit $?"
specs/P001-A.D/plan.md:0
specs/P001-A.D/spec.md:0
specs/P001-A.D/tasks.md:0
evidence/P001-A.D/postgres.txt:0
evidence/P001-A.D/suite.txt:0
exit 1
$ mkdir <scratch>/plant && cp evidence/P001-A.D/postgres.txt <scratch>/plant/ && printf ' /tm%s/x\n 10.0.0.%d:3128\n %08d-abcd-abcd-abcd-abcdabcdabcd\n http_prox%s=x\n' p 1 0 y >> <scratch>/plant/postgres.txt && grep -c -i -E '/tm[p]/|scratchpa[d]|_prox[y]|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|(^|[ =/@])([0-9]{1,3}\.){3}[0-9]{1,3}(:[0-9]+)?([ /:]|$)' <scratch>/plant/postgres.txt
4
