# P001-A.RIV · Plan

No tables, endpoints or screens: one evidence file of quotes, the answers in the spec, and the three Benchmark Law files changed in
place or by appended lines (spec R4 to R8).

Skills (rule 17, D-198 at register :798): deep-research (the reads of R3), lean-context (reads as command blocks; facts cited by
line, not pasted).

| file | change |
|---|---|
| `specs/P001-A.RIV/spec.md`, `plan.md`, `tasks.md` | new (version 1); T003 adds the answers of R3 and checks R1's cells and Q1 to Q5 against them |
| `evidence/P001-A.RIV/sources.txt` | new: T002's reads, in the format of `evidence/P001-A.R/sources.txt` |
| `benchmarks/metrics.md` | T004: R4 exactly (lines :1, :6, :11, :14, :15, :19 to :39 in place; a section appended after :41) |
| `benchmarks/gaps.md` | T004: R5, one row appended after :10 |
| `benchmarks/devices.md` | T004: R6, one line appended as :20 |
| `evidence/P001-A.RIV/review.md` | new: the review's typed findings and their answers (Rule 72) |
| proposals in the scratch folder (not committed) | RIV's section, report line and row RIV for `reports/P001-A.md`; the `HANDOFF.md` line; a register entry only if a read contradicts D-198 |

## The reads (T002; kind "documented read with quote")

- **Who:** Opus 5.5, tag `[head-band]`: documented reads stay with Opus until a new trial passes (D-224, register :1208).
- **How:** one transcript that one bash shell runs line by line, as R's and V's are. Its first lines define the helpers: `page
  <link>` fetches a page as plain text; `q '<fact>' '<pattern>'` prints the exact words of one fact or `not found: <fact>`.
- **One fact, one grep:** each fact has its own grep and its own not-found line. Each page's date line, if it has one, is one more
  fact. The first line of the output is the commit it ran at, and each page block names its link and read date.
- **Two runs:** the script is kept in the scratch folder, not committed. It is run once into `evidence/P001-A.RIV/sources.txt` and
  run again, and the two outputs are compared with `cmp`, as P001-A.V's T002 did (its work branch: a second run byte-identical).
- **Sources:** the rival's own pages only: onlyfans.com (terms, help, FAQ), classplus.co, YouTube Help (support.google.com/youtube),
  the Instagram Help Centre (help.instagram.com), and the Google Play listings of OnlyFans (if any), Classplus and its educators'
  apps. No link is known here, since nothing is read from the web at T001: T002 finds each page from the rival's own site and help
  search, and writes the link it read. Every page is fetched as text, and no image or video is fetched.
- **Never:** no login, no sign-up, no app install, no payment, no page with creator media, no rival's API.
- **Meaning:** what the quotes mean, each cell's word and every open question's default stay with the head (T003).

## Crucial test (D-208, `plan/crucial-test.md`)

`benchmarks/metrics.md`'s table is what the release gate compares (CLAUDE.md:204; kind 10, `plan/crucial-test.md:24`), and RIV's
documented rows are the first of their kind (kind 12, :26). So T003 to T005 and the fix pass are `[head]`. The reads choose
nothing, so T002 is `[head-band]` (D-224). The proposals, the review, the fold and the mark are `[overview]`. No path of
`gate.config.json` changes, so the level stays L3 (D-226, register :1302). RIV adds no path to the crucial list.

## Register

None by default: D-198 already decided the rivals, the rows and the files. If a read contradicts D-198 (for example, a rival
publishes no class, course or test feature, or a creator-economy area cannot be read without creator media), the fold takes the
next free id then (D-229 at d5f0d26) for an entry with that read's line as evidence.

## Review (Rule 70 as D-213 amends it, at L3 under D-226)

One Opus reviewer with both pairs of lenses:
- correctness: each quote holds the words, each cell's word follows its read, R4 to R6 match the diff line by line, no cited line
  moved (K11);
- evasion in normal work: a claim with no source, a "not documented" read as "offered", a page not the rival's own, a documents
  cell counted as a win, a message feature or content compared, a cell left without its reason.

Typed and graded findings (Rule 72) go into `evidence/P001-A.RIV/review.md`, and the head rules. One fix pass for blockers and
majors; a fix check by a new reviewer only after a fix pass. At most 2 versions (D-226). Minors go to a follow-up pocket.

## Hygiene block (before each commit, on the staged files)

```bash
O='specs/P001-A.RIV evidence/P001-A.RIV benchmarks'
git diff --cached --name-only -- $O | xargs -r node scripts/scan-logs.mjs
git diff --cached -U0 -- $O | grep -niE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|/[t]mp/|/[h]ome/|/[r]oot/|[c]laude-(opus|sonnet)|[0-9a-f]{32,}|[A-Za-z0-9+/]{40,}={0,2}' || echo clean
bash scripts/secret-scan.sh   # no argument: the whole tree; "total hits: 0" (the script reads any argument as a path)
```

Models are written "Opus 5.5" and "Sonnet 5.5". Then `node scripts/gate.mjs check`, `node scripts/summaries.mjs stale` and
`node scripts/summaries.mjs check`, run with `PATH=/opt/node24/bin:$PATH` and `env -u NODE_OPTIONS`, all exit 0.

## The fold (T010, T011)

- `reports/P001-A.md`: RIV's section of at most 5 lines and row RIV's report line of at most 160 characters (D-177);
  `HANDOFF.md`: one line. The head checks the paste against T006's exact text.
- The register entry only if T006 wrote one.
- Then the gate and both checks of `scripts/summaries.mjs`; merge into tribe with `--no-ff`; check again. After the merge, from
  the main checkout, `python3 scripts/progress.py mark P001-A.RIV done`.

## Cost estimate per task group (D-213, D-226; list prices; Opus 5.5)

| Group | Tasks | Estimate |
|---|---|---|
| Aim | T001 (this version, with the ledger row) | $6 |
| Reads | T002: 28 questions, about 20 pages, two runs | $4 |
| Answers, files, simplify | T003 answers and cell checks $1.50; T004 the three files $1; T005 simplify pass $0.50 | $3 |
| Proposals | T006 | $0.50 |
| Review | T007 review $2.50; T008 fix pass $1.50 ($0 with no blocker or major); T009 fix check $1 ($0 with no fix pass) | $5 |
| Close | T010 fold and merge $0.75; T011 mark $0.25 | $1 |
| | **Total (T001 to T011)** | **about $19.50; $17 with no blocker or major** |

`plan/05-builders-all.csv` has no row for P001-A.RIV, so the cap is the head's target, $20 (D-226: every brief states the cap). At
the cap the agent stops and commits what it has, and the head narrows the pocket or records the overrun (Rule 20).

## Risks

- A rival's page renders only with JavaScript: its facts print "not found" and stay "not documented"; the read tries the same
  rival's help or terms page, never another site.
- A page changes after its read date: the quote's command, re-run, shows it, and the newer read wins.
- A fact differs by country: the read quotes India's where the page splits by country, and says which.
- An OnlyFans help page embeds creator media: the read fetches text only, and a page that cannot be read without media is "not
  documented".
