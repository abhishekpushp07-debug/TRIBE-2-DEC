# P001-A.D · PostgreSQL version and install path

Phase P001-A (Build), pocket D, a doc pocket (D-167). Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:34-36`.
Changes a screen: no

## Restatement

Work runs on a disposable PostgreSQL inside the session (CLAUDE.md:243); production runs on DigitalOcean's managed PostgreSQL in
Bangalore (CLAUDE.md:245). The guide asks for PostgreSQL 15 or 16 with its data dir under `/app`, and for the version and the
install command (P001.md:34-36); its own rule is that preview matches the production major (GUIDE.md:706). This container installs
nothing at session start (D-157, register :46) and keeps nothing that is not pushed (:42).
D records what is installed, where the data dir can live, and what a major that is not installed costs here, measured without
changing the system. It picks one major for the session, CI and DigitalOcean, with the date by which it must be upgraded, and writes
OA-05's PostgreSQL line and the conflict with the guide's "15 or 16". No code changes.

**A person can:** create the DigitalOcean cluster at the right major (the owner); start that major here with a known install command
(E); re-run every measured fact (a reviewer).

## Requirements

- **R1. Installed here** (`evidence/P001-A.D/postgres.txt`): the PostgreSQL version, packages and cluster, and whether 16 has JIT;
  whether pg_stat_statements (scripts/pg-bootstrap.sh:73-74, :141) and btree_gist (set C, TRY_02_Engineering_V3, p. 422) ship with 16
  and with 18; whether a migration creates an extension, and how many keys default to `gen_random_uuid()`; the postgresql-16 versions
  in R3's verified lists, and whether the installed changelog names a CVE that postgresql.org lists as fixed in 16.16.
- **R2. The data dir:** whether the postgres user can reach the main checkout and the scratch folder; whether git ignores `.pgdata/`
  and `.pgdata-app.env`.
- **R3. PostgreSQL 18 with no change to the system** (apt sources, packages, apt lists and the 16 cluster's files the same before and
  after): apt, with its paths in new empty scratch folders, runs the image's PGDG setup script (read first, CLAUDE.md:61-63; unchanged
  since install; its keyring holding only the key postgresql.org publishes) and downloads an install without recommended packages,
  three times, with bytes, seconds and load; apt checks every signature and hash; every check that guards a later step stops the run
  when it fails. The maintainer scripts and licences are read; the extracted server prints `postgres --version`; the size of the JIT
  package it recommends is shown.
- **R4. One register entry** (D-NEW-1 in the orchestrator's proposals, the register's format) picks one major for the session, CI and
  DigitalOcean, from 16 and 18 (17 named; 19 out if DigitalOcean does not offer it). It weighs, each with its source: D-194 and what
  each major gives this schema (PostgreSQL's release notes: which features matter here, which do not); the launch timeline against
  each major's end of availability and end of life; DigitalOcean's versions and default per edition; the PostgreSQL that GitHub's
  runner images carry; the apt source's checks (CLAUDE.md:61-63), R3's measured cost, and the time of a real apt install (inferred).
  It states the current minor in each place, the date by which the chosen major must be upgraded, the undo, and, if 18, what changes
  for E and the amendment of D-157 :46.
- **R5. OA-05's PostgreSQL line** names the chosen major, as exact text for OWNER-ACTIONS.md with where it goes; a row for
  `plan/conflicts.md` sets the guide's "15 or 16" (P001.md:35, V-20 at GUIDE.md:706, the first build's D-132) against the choice,
  with the winner and why (CLAUDE.md:27).
- **R6. Labels and hygiene:** labels as D-195 sets them (a document fact is documented, with its link and read date, and the page's own
  last-verified date where it shows one); each evidence file's first line names its commit, and every command is a `$ ` line followed
  by its output; no scratch path, UUID, secret or network detail is committed (`node scripts/scan-logs.mjs` and greps for UUIDs, scratch
  paths, proxy settings and IP addresses find nothing in the staged files); D's report section as D-177 sets it: a summary of at most
  5 lines, naming its evidence files, the harness at both commits (D8), and the simplify pass's and each rework's numbers with their
  commits (CLAUDE.md:291, :293), ending "Next: E.", then one report line of at most 160 characters with those numbers.

## Out of scope

The bootstrap and how it gets the binaries in code (E); the inherited test-database files (P003-A.U, P003-A.D); the managed host's
roles, pools and limits (R); CI workflow files; tuning.

## Tests

None: a doc pocket (CLAUDE.md section 4; D-167).

## How success is measured

A reviewer re-runs the commands in `postgres.txt` and `suite.txt` and gets the same results, except times and what newer packages
change once published; the entry's choice, upgrade date and undo are explicit; OA-05's line and the conflicts row are ready to paste.

## Assumptions

The image keeps PostgreSQL 16 installed (D-157). Documents are as read on 9 Dec 2026.
