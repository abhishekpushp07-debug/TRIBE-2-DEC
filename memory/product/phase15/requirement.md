# Tribe 15 — Data contracts and exports

- **Phase version:** phase-15
- **Overall goal:** Every event has a registered, minimal and versioned contract, checked in CI and at runtime.
  - Exports are safe: literal text only, and only allowed rows.
  - Old event versions are adapted on purpose and default to restricted.
  - Who produces and who reads each event can be queried.
  - Newest privacy always wins in read models.
  - A contract version is retired only after its last user is proven gone.
- **Pocket cards:** `plan/tribe/pockets/tribe-015.md`, CS-217 to CS-222.
- **Owns:** `backend/modules/platform_contracts/` (new). Event-side hooks go in `platform_events/`.
- **Builds on:** T14-C1 (`288fa05`), including `platform_events`, the outbox/receipts/DLQ, replay, restrictions and the ops command line.
- **Decisions:** D-44 to D-51, and D-52 (the Tribe 15 choices).
- **Codebase mapping:**
  - `schema_registry`: a code registry in `platform_contracts/registry.py` plus a CI gate.
  - `event_inbox`: the existing `events_outbox` and `events_receipts`.
  - `data_lineage`: `platform_contracts/lineage.py`, generated from the registry and the code.
  - `export_manifests`: a new `contracts_export_manifests` collection.
  - `producer`: the module that owns the event.
  - `data_class`: one of `ids_only`, `internal` or `restricted`.
- **Not in scope:** user-facing exports, any UI, and any new HTTP route. Exports are operator-only through the command line (interpreted).

**Pockets, one commit each:**
- **P1** · CS-217 · Event schema registry with CI and runtime validation
- **P2** · CS-218 · Safe operator report export
- **P3** · CS-219 · Compatibility adapter for out-of-date event versions
- **P4** · CS-220 · Producer/reader lineage and the direct-access gate
- **P5** · CS-221 · Stale read-model invalidation: newest privacy wins
- **P6** · CS-222 · Contract version deprecation with an adoption window

## Functional requirements

### P1 · Register an event schema (CS-217)
- REQ-34 [always] The system shall register every event type with a version, producer, data_class, ordering key (`entity_id`, `rev`), retention, allowed fields with types and maximum sizes, and the accepted versions for each consumer.
- REQ-35 [always] The system shall forbid free-text or personal-data fields in any `ids_only` event: no field may hold an email, name, code, token, IP or raw text.
- REQ-36 [unwanted] If a code change emits an unregistered type, emits an unregistered field, or breaks consumer compatibility, then the system shall fail the CI contract gate with a named finding.
- REQ-37 [unwanted] If an event that breaks its contract reaches the relay at runtime, then the system shall dead-letter it as `contract_violation`, with no field values logged and no effect on the user's write.
- REQ-38 [always] The system shall keep each serialized event within 512 bytes (interpreted). The CI gate reports size and consumer count for each type.

### P2 · Validate a report export (CS-218)
- REQ-39 [event] When an operator runs `ops export <report> --operator --reason`, the system shall write a CSV containing only rows whose data_class the report allows. Restricted entities are excluded at the moment each row is written.
- REQ-40 [always] The system shall neutralise every cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return by prefixing `'`. Quoting keeps the text literal.
- REQ-41 [event] When an export finishes, the system shall record a manifest with the report, row count, classes, sha256, operator and reason, and no row contents.
- REQ-42 [unwanted] If a restriction is set while an export is running, then the system shall exclude that entity's remaining rows and record the exclusion count.

### P3 · Redrive an out-of-date consumer schema (CS-219)
- REQ-43 [always] The system shall map older event versions to the current version only through explicit, registered adapters tested on fixed fixtures.
- REQ-44 [unwanted] If an older event lacks scope or data_class, then the system shall treat it as `restricted` and never as public.
- REQ-45 [unwanted] If an event's version has no adapter, then the system shall hold it as `schema_refused` with a diagnosis code that names the version and the missing adapter.

### P4 · Inspect producer and reader dependencies (CS-220)
- REQ-46 [event] When an operator runs `ops lineage [--type|--collection]`, the system shall show the producers, event types, consumers, accepted versions, the collections each reads, and the current release manifest id.
- REQ-47 [unwanted] If a module reads another module's private collection directly, then the system shall fail the CI gate, unless the read is on a reviewed allowlist with a reason. An example is a consumer reading `identity_accounts` without going through identity's public function.
- REQ-48 [always] The system shall route the security-notice consumer's email lookup through an identity-owned public function, with no change in behaviour (interpreted).

### P5 · Test stale consumer invalidation (CS-221)
- REQ-49 [always] The system shall provide a projection helper that applies an update only when it is newer by `rev` and not covered by a restriction watermark.
- REQ-50 [unwanted] If a broader-audience projection update arrives after a newer restricted state, then the system shall keep the restricted state.
- REQ-51 [event] When an operator rebuilds a projection from the outbox, the system shall produce the same result as live application, with restricted entities still restricted.

### P6 · Deprecate a contract version (CS-222)
- REQ-52 [event] When an operator deprecates a contract version, the system shall record a compatibility window of at least 14 days (interpreted) and keep its adapter.
- REQ-53 [always] The system shall record, for each consumer and job, the last time it used each contract version, as an adoption report.
- REQ-54 [unwanted] If any consumer or scheduled job used the version within the window, then the system shall refuse to retire it and name the user.
- REQ-55 [unwanted] If a release rollback happens after a retirement, then the system shall not reopen restricted items.

### Boundaries
- REQ-56 [always] The system shall change only:
  - `backend/modules/platform_contracts/`
  - `platform_events/` hooks for validation, adapters, adoption and the consumer lookup
  - one identity public read function
  - the CI contract gate
  - migrations through `platform_schema`
  - `backend/tests/` and `docs/`
- REQ-57 [always] The system shall ship with no UI and no new HTTP route, leave identity responses unchanged, and leave `routes_digest` unchanged.

## Quality requirements
```
Q-1  Tag: Privacy.MinimalEvents
     Scale: registered event fields that can hold personal data or free text
     Meter: CI gate plus runtime scan
     Must: 0
     Plan: 0
Q-2  Tag: Correctness.ContractGate
     Scale: seeded bad changes (new type, new field, raw text, size, compatibility break) not caught by the gate
     Meter: 10 mutation fixtures
     Must: 0
     Plan: 0
Q-3  Tag: Security.ExportInjection
     Scale: exported cells that a spreadsheet would interpret as a formula
     Meter: 50 hostile fixture values
     Must: 0
     Plan: 0
Q-4  Tag: Privacy.ExportScope
     Scale: restricted rows present in exports, including a restriction set mid-export
     Meter: 1,000-row export with 50 restricted entities
     Must: 0
     Plan: 0
Q-5  Tag: Privacy.DefaultRestricted
     Scale: old-version events treated as broader than restricted when scope is missing
     Meter: fixture set of 100 old events
     Must: 0
     Plan: 0
Q-6  Tag: Privacy.NewestWins
     Scale: projections showing a broader state after a newer restriction
     Meter: 200 out-of-order deliveries plus a rebuild
     Must: 0
     Plan: 0
Q-7  Tag: Safety.Retirement
     Scale: versions retired while a consumer or job used them inside the window
     Meter: a simulated late scheduled job
     Must: 0
     Plan: 0
Q-8  Tag: Speed.ValidationOverhead
     Scale: p95 ms added per event by runtime validation in the relay
     Meter: 1,000 events
     Must: 2 ms
     Plan: 0.5 ms
Q-9  Tag: Speed.Lag
     Scale: p95 outbox lag after this phase
     Meter: 200 events
     Must: 5 s
     Plan: 2 s
```
