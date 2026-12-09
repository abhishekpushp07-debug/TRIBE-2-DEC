# P001-A.D · PostgreSQL version and install path

Phase P001-A (Build), pocket D, a doc pocket (D-195). Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:34-36`.
Changes a screen: no

## Restatement

Work runs on a disposable PostgreSQL inside the session (CLAUDE.md:243); production runs on DigitalOcean's managed PostgreSQL in
Bangalore (CLAUDE.md:245). The guide asks for PostgreSQL 15 or 16 with its data dir under `/app`, and for the version and the
install command (P001.md:34-36); its own rule is that preview matches the production major (GUIDE.md:706). This container installs
nothing at session start (D-157, register :46) and keeps nothing that is not pushed (:42).
D records what is installed, where the data dir can live, and what a major that is not installed costs here, measured without
changing the system. It picks one major for the session, CI and DigitalOcean, with the date by which it must be upgraded, and writes
OA-05's PostgreSQL line. No code changes.

**A person can:** create the DigitalOcean cluster at the right major (the owner); start that major here with a known install command
(E); re-run every measured fact (a reviewer).

## Requirements

- **R1. Installed here** (`evidence/P001-A.D/postgres.txt`): `postgres --version`; `dpkg-query -W` for the server, the client and
  postgresql-common; the first line of the server package's changelog; `pg_lsclusters`; the control files of pg_stat_statements
  (scripts/pg-bootstrap.sh:73-74, :141) and btree_gist (set C, TRY_02_Engineering_V3, p. 422); a `git grep` showing that no migration
  creates an extension, and the count of keys that default to the built-in `gen_random_uuid()`. From Ubuntu's indexes fetched in R3,
  each verified: the postgresql-16 version and package sizes it ships now; the installed changelog searched for a CVE that
  postgresql.org lists as fixed in 16.16.
- **R2. The data dir:** whether the postgres user can reach the main checkout and the scratch folder (`runuser -u postgres -- test -x`),
  and `git check-ignore -v .pgdata/ .pgdata-app.env`.
- **R3. PostgreSQL 18 with no change to the system:** no apt source added, no `apt-get install`, the 16 cluster untouched, each checked
  before and after. Into new empty scratch folders, timed by curl: the PGDG key, InRelease, Packages index and the .deb files of an
  install without recommended packages, and any dependency missing here from Ubuntu's archive with its own InRelease and index. The
  key's fingerprint equals the one postgresql.org publishes; each InRelease verifies with `gpgv`; each index's SHA-256 matches its
  InRelease, and each .deb's matches its index; the maintainer scripts are listed with `dpkg-deb -e` and read (CLAUDE.md:61-63); the
  server extracted with `dpkg-deb -x` prints its `postgres --version`. The evidence gives the hosts, bytes, seconds and the load.
- **R4. One register entry** (D-NEW-1 in the orchestrator's proposals, the register's format) picks one major for the session, CI and
  DigitalOcean, from 16 and 18 (17 named; 19 out if DigitalOcean does not offer it). It weighs, each with its source: D-194 and what
  each major gives this schema (PostgreSQL's release notes: which features matter here, which do not); the launch timeline against
  each major's end of availability and end of life; DigitalOcean's versions and default per edition; the PostgreSQL that GitHub's
  runner images carry; R3's measured cost, and the time of a real apt install (inferred). It states the current minor in each place,
  the date by which the chosen major must be upgraded, the undo, and, if 18, what changes for E and the amendment of D-157 :46.
- **R5. OA-05's PostgreSQL line** names the chosen major, as exact text for OWNER-ACTIONS.md with where it goes.
- **R6. Labels and hygiene:** labels as D-195 sets them (a document fact is documented, with its link and read date, and the page's own
  last-verified date where it shows one); the evidence's first line names its commit, and every command is a `$ ` line followed by its
  output; no scratch path, UUID, secret or network detail is committed (`node scripts/scan-logs.mjs`, a UUID grep and
  `node scripts/gate.mjs` pass on the staged files); D's report section has at most 15 lines, opening with a summary of at most 5 that
  ends "Next: E.", and its report line has at most 160 characters.

## Out of scope

The bootstrap and how it gets the binaries in code (E); the inherited test-database files (P003-A.U, P003-A.D); the managed host's
roles, pools and limits (R); CI workflow files; tuning.

## Tests

None: a doc pocket (CLAUDE.md section 4; D-195).

## How success is measured

A reviewer re-runs the commands in `postgres.txt` and gets the same results (times and bytes vary with the load it records); the
entry's choice, upgrade date and undo are explicit; OA-05's line is ready to paste.

## Assumptions

The image keeps PostgreSQL 16 installed (D-157). Documents are as read on 9 Dec 2026.
