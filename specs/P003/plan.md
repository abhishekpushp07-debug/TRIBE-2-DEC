# P003 · A.D and A.S plan

- D-201, D-223, D-233 lane 3, lean-context and the builder checklist apply.
- Plan 05 caps A.D at $38 (L1), A.S at $18 (L2). Codex spend is unavailable.
- Use the bootstrap's directory and port rules in one local client launcher.
- Rehearsal uses pg_dump and psql. Reporting uses psql. Keep peer login local.
- Test argument handling without privileges and both callers on a real PostgreSQL 18 cluster.
- Do not change role grants, seed SQL, connection strings or the schema comparison.
- A.U ($22, L2) aligns db/testdb.mjs with the bootstrap. The scripts/test harness runs the path checks.

## A.J · Single epoch (L1, $28 cap)

Use the existing forced policies and app.epoch_ok(). Replace the revoke
function in place. Use an empty disposable database per case with production
migrations through 0007, then add the 0008 pair. Exercise app_user on real
account rows. No role, route or sign-in changes. Inlining logout_everywhere,
retiring epoch_admin and command retries remain coordinated D-182 work.
The A02 data migration follows 0008.

## A.V · Restore smoke (L2, $20 cap, REQ-1221)

Use the local PostgreSQL 18 launcher and the migrated test template created by
make testdb. Stream one custom archive between two unique databases. Verify the
seeded counts before running the restored isolation suite, which adds rows.
Keep admin clients on the bootstrap socket. The integration run needs make build.
P001-A.R's managed-cluster recovery and the G22 drill stay separate.

## A.N · Index lint (L1, $18 cap)

Read the key count from pg_index in db/lint.mjs before comparing the leading
columns. Use a disposable PostgreSQL 18 clone with a two-column foreign key.
Verify both the failure text and a passing replacement index. No migrations.

## A.M · Timestamp precision (L1, $22 cap)

Use PostgreSQL type identities to check the two timestamp rules in
db/lint.mjs. Keep the formatted type for diagnostics. Use a single disposable
clone for both sides. Check only naming and types plus the shared clean case.
Refresh the index mutation receipt because it binds both edited files.
No migration or grant change.

## A.T · Query plans (L2, $24 cap, $29.50 fallback in plan 05)

Move the existing helper to a test-only TypeScript module compiled by the
API test build. The production config excludes test sources. The paths are
already reserved for the head, so keep the local work pending review.
Accept trusted fixture SQL only. ANALYZE executes it. Verify current_user and
the test clone name on the caller's connection. Check both owners with a
parameterized read, then use synthetic connection metadata for refusal cases.
Use the API build and only the T cases on a local clone. No CLI or schema edits.

## A.P · Staged constraints (L1, $22 cap)

Keep both helper signatures and existing diagnostic text. Distinguish a
relation name from a column or constraint name. Keep CHECK expressions
as trusted migration input. This is a single-column helper. No general
SQL parser, migration, role change or database connection change.
Use a separate contract test file and verify the two SQL steps on local
PostgreSQL 18. Integration waits for independent review.

## A.L · Missing policy inventory entries (L1, $22 cap)

A catalogue query alone cannot report a table that disappeared. Keep the
current expected names beside the exemptions in db/lint.mjs. Update that
inventory alongside any migration changing protected tables. Use the applied
test versions for fixture expectations. D-182 retains app.session_epochs.
Compare the existing clean-chain expectation against a clone with renamed
schemas, then exercise the production-only migration chain on an empty clone.
Rerun the index and type receipts bound to this lint and test file.
No changes to the runner, roles, migrations or policy definitions.

## A.O · Append-only history audit (L1, $28 cap)

The existing helper revokes direct permissions at the time of its call.
Check the resulting permissions during database lint so a later grant
cannot pass undetected. PostgreSQL can report effective table and column
permissions without changing the caller's role. Only the two test clones
receive temporary object grants. No role changes or edits to applied
migrations. The C-063 replacement of the helper remains a separate migration
to coordinate with the pending account epoch change.

## A.D · Seeded data integrity (L1, $38 cap)

Use the existing local client to read the three small seeded tables as
ordered JSON in memory. Compare PostgreSQL's text representation so the
client never rounds a timestamp or a bigint. Retain the actor-level checks
and the schema diff. Emit only table names for this comparison. Exercise a
temporary last test migration on disposable PostgreSQL 18 databases. No
edits to the migration runner, real migration files, roles or shared data.
For this run Node used the host checkout. A local relay forwarded the
launcher's runuser arguments to the disposable PostgreSQL 18 container.
The container ran its own pg_dump and psql on its local socket.

## A.U · Validate the timing count (L2, $22 cap)

The history helper imports emptyDb in a checked test. Type the existing
test database module at its source. Validate the optional benchmark count
before ensureTemplate and round timings after sorting. Use a missing
configuration file for the invalid CLI path. Run the local launcher
cases bound to testdb.mjs and the count cases. No cluster access here.

## A.O · Replace the history helper (L1, $28 cap)

D-234 in the P002 branch resolves C-063. Use the guide's P003 O and
REQ-1216. Do not read or copy the previous helper. For the first failure
start a disposable database with an inert predecessor and synthetic
tables. Install 0009 after the number reserved for the account epoch.
Move the old routine to a private rollback schema so that the down
migration can restore its identity without embedding its source. The
new function acts as the migration owner only when called by that
owner. Verify a second up and the production chain separately. Leave
the shared template, existing migrations, roles and policies unchanged.

## A.B · Fresh role installation (L1, $38 cap)

Apply D-181, D-182, D-190, D-234 and the fresh-install part of C-068.
Use only the role requirements and tests. Do not inspect the first
bootstrap. Load the proposed SQL in a private PostgreSQL 18 process
with no TCP listener and a new data directory per case. Read PGBIN
only for the binary directory. Never load credentials. Check with the
actual API and DDL logins. Prove that a late name collision leaves
the original role untouched. Check compatibility separately on an
empty database with numbered migrations including 0008 and 0009.
Do not replace the shared bootstrap or retire the old worker tests
until the worker and inherited test assumptions have been removed.

The D-235 decision on p002-health records both compatibility findings.
A migrator with SET alone cannot alter an existing account function.
Inherit only auth_admin through the explicit membership option. Keep
SET for epoch_admin for the numbered chain. Port the worker URL check
in spine.test.mjs and the worker outbox read in accounts.test.mjs with
D-181 before changing the dev setup. Provider provisioning and secret
issuance remain separate under D-190.

## A.G · Account isolation (L1, $40 cap)

D-234 excludes the original implementation. Use the P003 guide and the
account and isolation tests. Start with only permissive grants in a
disposable database and two seeded accounts. Exercise the API role,
not the migration owner. Add a restrictive policy per table in 0010.
The actor lookup reads session_epochs directly without looking back
into accounts (D-182). Keep the admin and worker paths unchanged.
Use EXPLAIN ANALYZE on synthetic rows. Rehearse the pair after 0008 and
0009 on a second disposable database. Keep legacy worker fixture setup
separate from application privileges (D-181, D-184, D-235).

The numbered predecessor already rejected uppercase actor bindings.
The permissive seed exposed that the first independent check allowed
them. R21 now requires canonical lowercase spelling in both places.
The worker's historical outbox and sweep fixtures directly insert an
epoch. Port those fixtures to the real test sign-in before integration.

## A.G · Worker fixture compatibility (R24)

The legacy worker tests alone issue an INSERT into session_epochs.
Use the real app.sign_in operation with a random synthetic subject.
Close exactly the resulting account.created setup event in the worker
fixture before creating jobs. Use the original barrier and sweep cases
on a new PostgreSQL 18 cluster with private Unix sockets. Allow the
test worker login in this cluster only. Keep D-181 retirement separate.

The isolated D-146 outbox sweep initially saw zero expired rows. Its
fixed clock preceded the SQL seed's current time, and a different test
used to reset that clock. Read the database clock after seeding for
this sweeper alone. The barrier held both claims open at once. All 50
jobs were distinct. The four focused cases passed together. No change
to the worker service, production roles or old account migrations.

R4 for this case was a diagnostic on the already modified test file.
The gate correctly refused that as a first receipt. Preserve that
record under evidence/P003/worker-clock. From the untouched outbox
test at b5f6c45 on the pre-0010 chain (through 0009), R5 reproduced
the same zero-row sweep. Its first file hash matches the phase base.
Reapply the fixture and clock changes together and check 0010.

## A.E and A.H · Confirmed commit (L1, $28 and $32 caps)

Use the PostgreSQL command tag already returned to the transaction
adapter. No extra round trip or retry. Use app.sign_in and ordinary
account tables under the new 0010 policies (D-184). Prove a previously
inserted recovery request is gone after a caught SQL error. Alternate
a pair of server-resolved records through the one-connection adapter
with context-free checks interspersed. Run the A.T defect receipt
because it binds the same file. The P002 connection options remain on
their own branch. No service connections or real accounts are used.

## A.F · Checked session shape (L1, $28 cap)

Use the Node runtime type guard for proxies and read the two own
descriptors without accessing arbitrary properties. Check the small
record before any connection is requested. Keep the existing caller
contract and generic errors. Use the F tests and refresh the two proofs
bound to the transaction adapter. No live account or lookup involved.

## A.U · API-only role configuration

Keep the public test helper compatible with seven old call sites. Resolve
the worker connection on first use, using the same configuration snapshot
as the other roles. Never use a fallback URL. Check inert connection
values and run the API role on a clean local PostgreSQL 18 cluster where
app_worker cannot log in. Retain the test provisioner only for test tools.
An API-only production installation has no test provisioner (D-235).

## A.D and A.B · Legacy jobs and account events on fresh roles

Use the existing local test launcher and fixed SQL for the historical
job seed and aggregate event checks. Switch to app_worker inside a
short transaction. Require a disposable clone before running either.
Rehearse with 0008 from the epoch branch and the normal test chain.
Keep the worker and the command probe untouched until D-181 and D-234
retirement. The host supplies the administrator for its own local
cluster only. No production role or grant changes.

## A.C · Validate inputs before a migration connection

The old numeric conversion accepted fractional counts, rounding up in
the rollback loop. It also accepted Infinity as a request to undo every
entry. Unknown long options were silently ignored. Use an isolated
environment without DATABASE_URL to test command parsing. Then verify
a valid single and multi-step rollback on a fresh, disposable ledger.
Only the argument parser changes. Preserve P002's transport and role
checks when integrating the two edits to the runner.

The scoped runner cases found an old expectation for the latest name.
The chain now includes 0010, outside the previous 0000 through 0009
range. The runner correctly refused pending 0000_late. Match its entire
error against the newest filename from the unmodified migration folder.
Refresh the four receipts bound to the same spine test.
