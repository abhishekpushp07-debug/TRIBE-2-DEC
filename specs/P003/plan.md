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
