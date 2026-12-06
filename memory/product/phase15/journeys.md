# Tribe 15 — Journeys

All journeys run through the operator command line, CI or the backend. There is no UI.

## P1 · Event schema registry
- **JRN-30** (P1)
  - steps: Run the CI contract gate on the current code.
  - expected:
    - 0 findings.
    - Every emitted event type (the four `identity.*` events) is registered, with version, producer, data_class, ordering, retention, fields, size and consumers shown.
- **JRN-31** (P1, race)
  - steps: Add a raw text or email field to an event in a test fixture, then run the gate.
  - expected: The gate fails with a named finding about a forbidden field.
- **JRN-32** (P1)
  - steps: Seed fixtures for an unregistered type, an unregistered field, an oversize event and a consumer compatibility break.
  - expected: Each fails the gate with its own finding (Q-2).
- **JRN-33** (P1, runtime)
  - steps: Push an event that breaks its contract into pending at runtime.
  - expected:
    - It is dead-lettered as `contract_violation`.
    - No field values appear in the logs.
    - The user's write succeeded.

## P2 · Report export
- **JRN-34** (P2)
  - steps: Export a report as an operator.
  - expected:
    - The CSV holds only allowed classes.
    - A manifest records the row count, classes and sha256, with no row contents.
    - Running it without `--operator` and `--reason` is refused.
- **JRN-35** (P2, race)
  - steps: Export values that start with `=`, `+`, `-`, `@`, a tab or a carriage return.
  - expected: Every such cell is prefixed with `'` and opens as literal text.
- **JRN-36** (P2, race)
  - steps: Set a restriction on an entity while its export is running.
  - expected: The entity's remaining rows are excluded, and the exclusion count is in the manifest.

## P3 · Old-version adapter
- **JRN-37** (P3)
  - steps: Replay fixture events of an older version through the registered adapter.
  - expected: The outputs match the fixed expected fixtures.
- **JRN-38** (P3, race)
  - steps: Replay an old event that has no scope or data_class.
  - expected: It is treated as restricted and never as public.
- **JRN-39** (P3)
  - steps: Replay an event version that has no adapter.
  - expected: It is held as `schema_refused`, with a diagnosis naming the version and the missing adapter.

## P4 · Lineage
- **JRN-40** (P4)
  - steps: Run `ops lineage --type identity.account_locked`.
  - expected: It shows the producer, consumers, accepted versions, the collections read and the current release manifest id.
- **JRN-41** (P4, race)
  - steps: In a fixture, read `identity_accounts` directly from a non-identity module, then run the gate.
  - expected: The gate fails, unless the read is on the reviewed allowlist with a reason.
- **JRN-42** (P4)
  - steps: Lock an account after the consumer moves to identity's public lookup.
  - expected: The notice is the same as before, and the receipt is `applied`.

## P5 · Newest privacy wins
- **JRN-43** (P5, race)
  - steps: Deliver a broader-audience projection update after a newer restricted state.
  - expected: The projection stays restricted.
- **JRN-44** (P5)
  - steps: Rebuild the projection from the outbox.
  - expected: The result equals live application, and restricted entities stay restricted.

## P6 · Deprecation
- **JRN-45** (P6)
  - steps: Deprecate a contract version.
  - expected:
    - A window of at least 14 days is recorded.
    - The adapter stays.
    - The adoption report shows last use for each consumer and job.
- **JRN-46** (P6, race)
  - steps: Have a scheduled older job use the version after all online callers have switched, then try to retire it.
  - expected: Retirement is refused, and the job is named.
- **JRN-47** (P6, rollback)
  - steps: Roll back after a retirement.
  - expected: No restricted item reopens.

## Regression
- **JRN-48** (regression)
  - steps: Run all suites, the contract test and the harness.
  - expected:
    - All pass.
    - JRN-1 to JRN-29 still hold.
    - `routes_digest` and identity responses are unchanged.
