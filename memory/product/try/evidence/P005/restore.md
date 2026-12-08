# P005 restore

Migrations changed since base:
- db/migrations/0004_key_sweep.down.sql
- db/migrations/0004_key_sweep.sql

Rollback: `node db/migrate.mjs down <n>` runs the paired .down.sql files; rehearsed by `make migrations`.
