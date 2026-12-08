# P006 restore

Migrations changed since base:
- (none: nothing to roll back in the database)

Rollback: `node db/migrate.mjs down <n>` runs the paired .down.sql files; rehearsed by `make migrations`.
