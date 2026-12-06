# Tribe 15 P6 · CS-222 results (contract version deprecation)

Base: T15 P5 `fbc5fba`. Freeze: `freeze.md`. Module: `platform_contracts/versions.py`.

## What was built
- **`ops contract deprecate --type T --version V --operator --reason [--window-days N]` (REQ-52)**
  - The window is at least 14 days, and 14 by default.
  - It records `contracts_versions/<type>@v<V>` with `deprecated_at`, `window_ends` and `adapter_kept`.
  - The adapter stays.
  - A window is only ever extended.
  - Every action, refusals included, is audited on the document.
  - It refuses `@`, a window under 14 days, the current version, and an unknown type or version.
- **Adoption report (REQ-53)**
  - `contracts_adoption` has one document per actor and (type, version), with `first_used_at` and `last_used_at`
    (`$max`). Its index is added by the migration `platform_contracts.0002_index_adoption`.
  - The actors are `consumer:security_notice`, `consumer:security_state`, `relay`, `replay:<run_id>` (a contextvar
    set by `replay.apply`), `export:<report>`, and `job:<name>` for scheduled jobs.
  - A process writes at most once per actor, version and minute, checked in memory first.
  - `ops contract adoption --type T` shows the versions and the actors.
- **`ops contract retire` (REQ-54)**
  - It is refused before the window ends (`window_open`).
  - It is refused, naming every user, if any actor used the version since the deprecation, or if open outbox rows
    or pending owner events of that version are waiting (`outbox:open_rows`, `pending:<source>`).
  - Otherwise it does a compare-and-set to `retired`:
    - `mode: adapter` when an adapter path exists (it is kept);
    - otherwise `mode: held`: old events are held as `schema_refused` with the diagnosis `retired:<type>:v<V>`.
      They are never dropped.
  - It prints the entry for the reviewed `docs/contracts/retirements.json`.
- **CI:** if a version leaves the registry's `old_versions` without an entry in `retirements.json`, the gate
  reports `removed_without_retirement`.

## Measurements
| Check | Result | Target |
|---|---|---|
| **JRN-45** | Window 14 days (±2 min), `adapter_kept: true`, the adapter is still registered, and the audit records `deprecate`. Re-running with 30 days extends it. Refused: 13 days, `@` in the operator or the reason, the current version, an unknown type. | ✅ |
| **REQ-53** live | After real flows, the report names `consumer:security_notice` (v0 and v1), `consumer:security_state` v1, `relay` v1 and `export:receipt_outcomes` v1. | ✅ |
| **Q-8**: 1,000 v0 events, adapt + validate (+ adoption) | p95 **0.0109 ms → 0.0127 ms with adoption** (median 0.0084 ms). **4 writes** for 1,000 events (4 types, once per minute). | < 2 ms, no measurable cost ✅ |
| **REQ-54** | Refused in order: `window_open`, then `in_use` naming `job:nightly_rollup`, then `in_use` naming `outbox:open_rows`. Then retired in mode `adapter`, with the adapter kept. A second retire is refused (`retired`). Audit: `deprecate`, `retire_refused` ×3, `retire`. | ✅ |
| **JRN-46** (race) | Every online caller switched before the window (last use 16 days ago), and the window had ended. A scheduled replay apply of v0 events then ran inside the window. Retire is refused: `in_use`, users `["replay:<run_id>"]`. | ✅ |
| **Held mode** (no adapter) | A v0 event is held: receipt `schema_refused` with diagnosis `retired:identity.account_locked:v0`, a DLQ entry with the same diagnosis, and the outbox row kept. | ✅ |
| **CI** | Removing v0 from `old_versions` gives `removed_without_retirement`; with a recorded retirement it is green. The real tree gives `[]`. | ✅ |
| **Q-7**: 40 retire attempts over 4 types (in use or not, window open or closed) | 20 retired, **0 retired while in use**. Every other attempt was refused with `in_use` or `window_open`. | 0 ✅ |
| **JRN-47** (rollback): v0 retired, then T15 P4 code (`git archive ea8df37`) run against the data | The restricted account's receipts are unchanged: **0 reopened**. The projection collection is byte-equal: **0 rows widened**. The old build still served the unrestricted account: 1 notice, receipt `applied`. | 0 ✅ |

## Deviations
1. **Retirements are recorded twice:** in the database (`contracts_versions`, the operational state) and in the
   reviewed file `docs/contracts/retirements.json`, which CI can read without a database. `ops contract retire`
   prints the file entry.
2. **Open and pending work counts as use.** Open outbox rows and pending owner events of the version block a
   retirement, as well as recorded actors, because some consumer will still run them.
3. **Exports record the current version** of each exported type. They read receipts and DLQ entries, not events.

## Environment finding (affects the flake watch)
- **A full run had 2 failures, both `connection closed`:**
  - `e1_tests/test_tscheck_t10_index.py::test_scratch_explain_and_killop_cleanup_then_rerun`
  - `e1_tests/test_tscheck_t14_jrn28_privacy.py::test_t14_artifacts_and_ops_output_hold_no_pii`
- **Root cause: `mongod` aborted** at 18:32:26 with `TooManyFilesOpen: error in creating eventfd: Too many open
  files, errno: 24`, and supervisor restarted it. Its soft limit is **1024 open files**.
- **The mongod log also shows 7,534 earlier `Too many open files` errors** on accepting connections at 17:33. That
  is a likely root cause of the earlier `connection closed` flakes.
- **The re-run was clean** (below). I sampled its file descriptors every second: the peak was **920 of 1024**.

See `full_suite.md` for the freeze.
