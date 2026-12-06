# Tribe 10 — Journeys

These are mostly operator and API journeys, because this phase has no UI.

- **JRN-1** (P1)
  - steps: Run the schema command line: `status`, then `plan`.
  - expected:
    - The ledger lists the adopted baseline indexes and the new Tribe 10 migrations, each with its kind, owner, state and counts.
    - Nothing was rebuilt, and the app's start-up still creates its indexes as before.
- **JRN-2** (P1)
  - steps: Register a test `expand` migration that renames or removes a field, and one that uses whole-document replacement.
  - expected: Both are refused at registry check time, or by the static test, with a clear reason.
- **JRN-3** (P1, mixed versions)
  - steps:
    1. Run the T9-C1 code (an old worktree) and the current code against the same preview database.
    2. Run the Tribe 8 and 9 API flows on both at once: sign in by ticket, list and rename devices, add a backup email, lock and unlock.
  - expected:
    - 0 errors.
    - No field written by the new code disappears after the old code writes the same document.
    - Both serve every existing flow.
- **JRN-4** (P1, flag gate)
  - steps: Give a test flag `requires_migrations` naming a migration that is not completed, then try to turn the flag on in preview.
  - expected:
    - The flag tool refuses and names the missing migration.
    - After the migration completes, the flag can be turned on.
- **JRN-5** (P2)
  - steps:
    1. Run the `identity_accounts` backfill.
    2. Pause it halfway (on a synthetic copy with 200,000 documents).
    3. Write live changes to some documents not yet processed and to some already processed.
    4. Resume.
  - expected:
    - The final counts equal an uninterrupted run.
    - 0 duplicates, 0 missed documents, and no live change overwritten.
    - The checkpoint survives a restart of the worker process.
- **JRN-6** (P2, health signal)
  - steps: Lower the latency budget so it trips during a backfill.
  - expected:
    - The backfill pauses by itself and records which signal tripped.
    - It resumes cleanly once the operator resumes it.
- **JRN-7** (P3)
  - steps: Run the `identity_sessions` Devices index migration for an account with 1,000 synthetic sessions.
  - expected:
    - The before and after plans are recorded.
    - Examined per returned is at most 2 after the build.
    - The Devices list p95 stays within budget during the build.
- **JRN-8** (P3, cancel)
  - steps: Cancel an index build halfway, for example with killOp on a large synthetic collection.
  - expected:
    - No partial index remains, and the migration is `failed` with the cleanup recorded.
    - Queries still work on their old plan.
    - A rerun succeeds.
- **JRN-9** (P4)
  - steps: Put unknown enum values straight into synthetic documents: `security_state: "SUSPENDED_V2"`, `age_state: "teen_verified"`, an unknown provider, an unknown device.
  - expected:
    - The locked account is treated as locked, and age as not confirmed.
    - The unknown provider can't be used to sign in, and the device shows as `unknown`.
    - No 500s.
    - The logs carry the field and value names with no user data.
    - Writers refuse to write unknown values.
- **JRN-10** (P4)
  - steps: Compare the OpenAPI of T9-C1 with the current one, and run differential reads (old code vs new code) on the same fixtures, including data restored from a dump.
  - expected:
    - Only additive differences in the API.
    - Identical reads for every known value.
    - Restrictive reads for unknown values.
- **JRN-11** (P5)
  - steps: Try a `contract` migration on a synthetic deprecated field four times: with no approval, with no archive, with one runtime read counted during the window, and with code still referencing the field. Then run it with all three proofs.
  - expected:
    - The first four are refused and stay `blocked`, each naming the missing proof.
    - The last one archives the values first, then removes the field.
    - A release rollback does not bring the field back.
- **JRN-12** (regression)
  - steps: Run the Tribe 8, 9 and 9w journeys, the canonical 404 probe and the harness.
  - expected:
    - All pass.
    - `routes_digest` changes only if new operator routes were added. (None are expected, because the runner is command line and startup only.)
