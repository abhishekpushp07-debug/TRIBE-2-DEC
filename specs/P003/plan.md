# P003 · A.D and A.S plan

- D-201, D-223, D-233 lane 3, lean-context and the builder checklist apply.
- Plan 05 caps A.D at $38 (L1), A.S at $18 (L2). Codex spend is unavailable.
- Use the bootstrap's directory and port rules in one local client launcher.
- Rehearsal uses pg_dump and psql. Reporting uses psql. Keep peer login local.
- Test argument handling without privileges and both callers on a real PostgreSQL 18 cluster.
- Do not change role grants, seed SQL, connection strings or the schema comparison.
- A.U ($22, L2) aligns db/testdb.mjs with the bootstrap. The scripts/test harness runs the path checks.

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
