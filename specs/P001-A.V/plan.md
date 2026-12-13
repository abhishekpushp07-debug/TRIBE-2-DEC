# P001-A.V · Plan

No tables, endpoints or screens: one evidence file of quotes (if Q1 A), the answers in the spec, one register entry, and the
fold's texts.

| file | change |
|---|---|
| `specs/P001-A.V/spec.md`, `plan.md`, `tasks.md` | new (version 1); T003 adds R1 to R8's answers |
| `evidence/P001-A.V/sources.txt` | new, if Q1 A: T002's reads, in the format of `evidence/P001-A.R/sources.txt` |
| `evidence/P001-A.V/review.md` | new: the review's typed findings and their answers (Rule 72) |
| proposals in the scratch folder (not committed) | the register entry; V's section, report line and row V for `reports/P001-A.md`; the `HANDOFF.md` line; the API's cost line for `OWNER-ACTIONS.md` with its Hinglish text (Q3 A); D-220's three amended lines (Q4 A) |
| at the fold | `plan/02-decision-register.md` (the entry; D-220 :1155, :1157, :1158 if Q4 A), `reports/P001-A.md`, `HANDOFF.md`, `OWNER-ACTIONS.md` under :54-56 (Q3 A); P002-A.Y's rows, `plan/04-builders-P001-P004.md:87` and `plan/05-builders-all.csv` (D-229: L2, $9-22), and the totals `plan/tools/builders-plan.py` writes from them |

## The reads (T002, if Q1 A; kind "documented read with quote")

One transcript that one bash shell runs line by line, as R's is: `page <link>` fetches a page as plain text and `q '<fact>'
'<pattern>'` prints the exact words of one fact or `not found: <fact>`; each page's "Last verified" line is one more fact. No
login page, control panel, account, key or call to `api.digitalocean.com`. Two runs byte-identical. The kind stays with Opus (D-224).

Pages, as best known at T001 (no web read here; T002 confirms each link, a moved page under its new link), under
`https://docs.digitalocean.com/products/app-platform/`: `reference/app-spec/` (`health_check`, `instance_size_slug`, a job's
`kind: PRE_DEPLOY`, `ingress`), the how-to pages on health checks, deployments and rollback, and jobs; `details/pricing/` and
`details/limits/` (instance sizes, memory, build limits, monthly prices in BLR1); and node-postgres's SSL page
(`https://node-postgres.com/features/ssl`) for what `sslmode` in a connection string does. Facts to quote: what a failed check
does (restart or stop routing) and its defaults; how a deploy replaces an instance (overlap, SIGTERM grace); what a failed
PRE_DEPLOY job does; how a rollback is made and what it does to the job; the sizes and prices; the router's proxy hops; whether
a service must bind all interfaces. At most 8 pages.

## The register entry (T003 writes it in the scratch folder; pasted at T009)

The next free id at the fold: `HANDOFF.md` names D-228 and C-128 next, and the register's last entry is D-227 (:1362); if another
pocket takes D-228 first, V takes the next. Outline, at most 700 words:
- **Title:** "D-228 · Wiring: how the session and App Platform reach, start, migrate, recover and undo the API (P001-A.V)".
- **Status:** decided by P001-A.V (D-195, register :713, :720); amends D-220's three lines (:1155, :1157, :1158) if Q4 A; keeps
  D-190, D-221, D-223 and R's Q1 ruling.
- **Evidence:** measured (file:line at the fold's base) and documented (`evidence/P001-A.V/sources.txt` lines, with links and
  read dates; R's, H's and J's reads by their spec lines).
- **Options:** (a) migrations at the API's start, the API checking its own schema; (b) migrations as the PRE_DEPLOY job and the
  API never migrating (D-190); for `/api`: (c) an ingress rule at `/api` keeping the prefix; (d) the API on its own host.
- **Choice:** one bullet each for reach here (R1), reach on App Platform (R2), start and restart (R3), migrations (R4), crash
  recovery (R5), connections and TLS (R7), the owner's part (R8) and undo (R6), each naming the pocket that proves it live.
- **Reason** and **Undo** (the plain process here stays; before the first deploy, delete `.do/app.yaml`'s parts this entry set).

## Crucial test (D-208, `plan/crucial-test.md`)

The entry decides how migrations run in production (kind 3), how the database connection is secured (kind 9) and sets the first
wiring pattern (kind 12), so T003, T004 and T007 are `[head]`. The reads choose nothing and change no listed path, so T002 is
`[head-band]` (D-224), as R's was. The proposals, the review, the fold and the mark are `[overview]` (`plan/05-builders-all.csv:23`).
V adds no path to the crucial list.

## Review (D-226 L3, register :1302-1306: one Opus review)

One Opus reviewer with both pairs of lenses, since there is no production diff: correctness, with a spec and fact check (every
fact at its file:line or `sources.txt` line, every label, every requirement answered, the entry's Choice against D-190, D-195,
D-220, D-221, D-223 and R's rulings); and evasion in normal work (a claim with no source, a "not documented" read as "allowed", a
pod behaviour assumed on App Platform, a restart loop the health check could cause, an owner act or cost left out, a code change
hidden in a doc pocket, a choice that takes a value P002-A.Q owns). Findings typed and graded (Rule 72) in
`evidence/P001-A.V/review.md`; the head rules. One fix pass for blockers and majors; a fix check by a new reviewer only after a
fix pass. At most 2 versions. Minors go to a follow-up pocket.

## Hygiene block (before each commit, on the staged files)

```bash
O='specs/P001-A.V evidence/P001-A.V'
# At T009, O also lists the fold's files: plan/02-decision-register.md plan/04-builders-P001-P004.md plan/05-builders-all.csv
# plan/05-builders-all.md reports/P001-A.md HANDOFF.md OWNER-ACTIONS.md (fix check V8-14).
git diff --cached --name-only -- $O | xargs -r node scripts/scan-logs.mjs
git diff --cached -U0 -- $O | grep -niE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|/[t]mp/|/[h]ome/|/[r]oot/|[Pp][Rr][Oo][Xx][Yy]=|[0-9a-f]{32,}|[A-Za-z0-9+/]{40,}={0,2}|([0-9]{1,3}\.){3}[0-9]{1,3}|[c]laude-(opus|sonnet|haiku)' || echo clean
bash scripts/secret-scan.sh --staged   # total hits 0
```

Models are written "Opus 5.5" and "Sonnet 5.5", never by id. Addresses are written in words ("loopback", "all interfaces"), so
the address pattern stays silent; `sources.txt` quotes may hold one, and each hit there is read and named in the commit message.

## Cost estimate per task group (D-213, D-226; list prices, Opus at $4 in and $20 out per million tokens)

| Group | Tasks | Estimate |
|---|---|---|
| Aim | T001 (this version) | $6 |
| Reads | T002 (at most 8 pages) | $1.50 |
| Answers, entry and simplify | T003 $1.50, T004 $0.50 | $2 |
| Proposals | T005 | $0.50 |
| Review, fix, check | T006 $2; T007 $1 and T008 $0.75 ($0 each with no blocker or major) | $3.75 |
| Fold, merge and mark | T009 $0.75, T010 $0.25 | $1 |
| | **Total (T001 to T010)** | **about $14.75; $13 with no blocker or major** |

The cap is $16, row P001-A.V's high in `plan/05-builders-all.csv:23` (low $8). A group that reaches twice its line, or the pocket
at $16, stops; the agent commits what it has and the head narrows the pocket or records the overrun (D-226).

Skills (rule 17, D-198): spec-kit (spec, plan, tasks first), lean-context (reads as command blocks), deep-research (the reads).

## Risks

- A page names no restart, rollback or failed-job behaviour; the fact stays "not documented" and P002-A.Y checks it live.
- A page changes after the read date; the quote's command, re-run, shows it, and the newer read wins.
- The entry drifts into `.do/app.yaml`'s values; the review's evasion lens checks that V decides methods and P002-A.Q writes values.
- D-228 is taken by a pocket merged first; T009 takes the next free id and renames it in every proposal.
