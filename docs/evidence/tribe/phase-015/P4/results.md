# Tribe 15 P4 · CS-220 results (lineage and the direct-access gate)

Base: T15 P3 `6179479`. Freeze: `freeze.md`.

## What was built
- **`ops lineage [--type T | --collection C] [--json]` (REQ-46)**
  - It is command line only. It uses no route and no database, and its output holds no data values.
  - It shows:
    - the producers and event types, with version, class, `old_versions` and adapters (all from the P1 registry and
      the P3 adapters);
    - the consumers, with their module (found by scanning for each module's `CONSUMER` constant) and accepted
      versions;
    - what each module reads and writes, and each collection's owner, readers, writers and allowlist reason;
    - the release manifest id. It comes from `OPS_RELEASE_URL`'s `/api/v1/release` when that is set, and otherwise
      from the local manifest, which is the same source the route serves.
  - **Generated from code:** `platform_contracts.lineage.scan()` is a static AST scan of every module under
    `backend/modules/`, tests excluded. It handles:
    - `d.x` and `d["x"]`;
    - `d[CONST]`, including constants imported from another file;
    - `d[var]`, where `var` loops over a constant tuple;
    - `d[rep.source]`, through the dataclass call sites.
  - Each access is classed as a read or a write by its method.
  - A collection's owner is the module whose name prefix it carries; otherwise it is the module that writes it.
- **Direct-access gate (REQ-47)**
  - The event contract gate now adds `direct_access:<module>-><collection>` for any access to another module's
    private collection that is not covered by `docs/contracts/direct_access_allowlist.json`.
  - An entry covers only the files it names, and only with a reason.
  - An entry that no longer matches the code fails as `allowlist_stale:<…>`.
  - The list starts with the current real cross-module access (6 entries), each with its reason:
    - the outbox `pending_events`, for the relay, ops, DLQ and restrictions;
    - the P2 exports' three reads;
    - the integrations kill-switch read;
    - the canary-timing audit read.
- **REQ-48:** `modules/identity/public.py` adds `main_email_for(d, entity_id)`.
  - It returns `MainEmail(email, security_version)`, and the email is hidden from `repr`. It returns `None` when
    there is no account.
  - The security-notice consumer now uses it and no longer reads `identity_accounts`.
  - `consumer.py` is removed from the `platform_events->identity_accounts` entry. If it were added back, it would
    show as stale.

## Measurements
| Check | Result | Target |
|---|---|---|
| **Lineage runtime**, CLI, 5 runs | p50 0.97 s, max 0.99 s, including interpreter start | < 5 s ✅ |
| **JRN-40** `--type identity.account_locked` | Producer `identity`. Consumer `security_notice` (`platform_events`) accepts [1]. Adapter `v0->v1`. Collections read and written are shown, and the release manifest id matches `info.serving()`. No `@`, `acc_` or `evt_` in any output. | ✅ |
| **JRN-41** fixture: a module `reports` reads `identity_accounts`, written both as `d.x` and as `db[CONST]` | `direct_access:reports->identity_accounts`. The finding stays with a blank reason or with the wrong file. It is green only with an entry that has a reason and the right file. | ✅ |
| Real tree | `gate.findings()` is `[]`. Without the list, the real `platform_events->identity_accounts` access is found, so the gate genuinely looks. | ✅ |
| **JRN-42 / JRN-4** after the move | The T13 JRN-4 journey re-runs unchanged: the same bilingual notice, receipt `applied`/`sent`, replay sends nothing. The preview refusal and the send budget re-run unchanged. No `@` in the app logs. | ✅ |
| **P3 condition**: requeue of a held `schema_refused` entry after its adapter exists | Restricted after the hold: `restricted`. Discarded: `discarded`. Receipt already final for another reason: `final_receipt`. The normal case is requeued, then sent once, then a second requeue is refused. 1 send in total. | ✅ |
| **Q-9** re-check | 200 events: p50 1.02 s, **p95 1.36 s**, 0 contract violations | 5 s ✅ |

## Deviations
1. **The allowlist is per file, not only per `<module>-><collection>` pair.** The finding code is exactly as
   specified. Per-file entries let REQ-48 remove the consumer from the `platform_events->identity_accounts` access
   while the relay's outbox access stays listed.
2. **Ownership is derived from module prefixes and writers,** not from a hand-written map. `platform_schema` is
   treated as shared infrastructure.
3. **`server.py` is outside the scan.** It is the app shell, not a module.

See `full_suite.md` for the freeze.
