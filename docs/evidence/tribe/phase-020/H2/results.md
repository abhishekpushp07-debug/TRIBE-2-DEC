# T20 H2 — recovering a stuck migration (REQ-158, REQ-159; JRN-114; the D-77 gap)

Labels: **measured**, **inferred**, **guessed**.

- **Command:** `python -m modules.platform_schema.cli recover <migration_id> --operator <name> --reason <text>`
  (the existing schema CLI; there is no `platform_schema.ops`). Runbook: `docs/ops/preview-environment.md`.
- **Behaviour (`ledger.recover`):** only a record at `running` while the runner lease `schema_runner_lease` has
  expired (or was never taken). A compare-and-set on the attempt it saw moves it to `paused`
  (`notes.paused_by: {signal: recover, attempt}`), fencing the dead attempt, and writes one IDs-only row in
  `schema_audit` (`at, kind, migration, attempt, operator, reason`). `resume` then continues from the checkpoint.
  A live lease, another state or an unknown migration: refused, no write, exit 1. Missing or address-bearing
  `--operator`/`--reason`: exit 2.
- **Tests** (`tests/test_t20_h2_recover.py`, measured): expired lease → paused, 1 audit row, the dead attempt's late
  `advance` is refused, `resume` → `completed` with 0 documents below target; live lease and `completed` → refused
  with the record byte-equal before and after and 0 audit rows; CLI wiring and exit codes 0/1/1/2/2 (no DB client).
- **Suite:** 972 passed, 1 failed, 6 skipped (measured). The failure was this pocket's own live-lease test: its lease
  time was taken at import, so it had expired by the time the test ran late in the suite. Fixed to take the time per
  call; the file then passed 3/3 alone (measured). The P1 suite run includes it again.
- **Gates:** contract `[]`, events `True []`, policy `[]`; harness exit 0, hygiene clean (586 files) (measured).
- **Deviation:** the target state is `paused` (operator-resumed, as every paused run is), not an automatic restart;
  the startup runner never claims `running` or `paused` records by design (T10 REQ-11) (inferred from the code).
