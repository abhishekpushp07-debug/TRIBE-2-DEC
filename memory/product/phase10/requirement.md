# Tribe 10 — Schema evolution discipline

- **Phase version:** phase-10
- **Overall goal:** Every data change from now on follows **expand → backfill → switch → contract**. Each step is resumable, reversible and measured. Old and new app versions can run side by side without losing data, and nothing gets wider access because of a value it doesn't recognise.
- **Pocket cards:** `plan/tribe/pockets/tribe-010.md`
  - CS-151 compatible change
  - CS-152 batched backfill
  - CS-153 online index
  - CS-154 mixed-version contract
  - CS-156 retire old schema
  - CS-155 moves to the Tribe 93 audit.
- **Source:** PB p.335–346, AR p.429–440.
- **Database:** MongoDB (D-01). The rule mapping is in `plan/03-emergent-fit.md` §3: a versioned document `schema_v`, resumable backfill jobs and dual-read adapters.
- **Decisions:** D-01, D-36 (separate versions), D-38 (deploy at the end), D-39 (Tribe 10 choices).
- **Starts from:** candidate T9-C1 (`1dd00be`). Indexes are currently created at app start by each module, for example `identity/sessions.py:80–85` and `identity/accounts.py:88–90`.
- **No UI in this phase.** So there is no 10w web phase, and no mobile change.

**Pockets, in order, one commit each:**
- **P1** · CS-151 · Migration ledger, registry, the `schema_v` convention, expand-only rules, the mixed-version proof
- **P2** · CS-152 · Batched, checkpointed, pausable backfill
  - Real target: `identity_accounts` gets explicit `security_state`, `security_version`, `identities_version` and `schema_v` (values that are only implied by "missing = 0" today).
- **P3** · CS-153 · Online index build, verify and cleanup
  - Real target: the Devices list query on `identity_sessions`.
- **P4** · CS-154 · Mixed-version persistence contract
  - Enum registry; unknown values are read as the most restrictive meaning.
  - Differential reads, old vs new.
- **P5** · CS-156 · Contraction gate
  - Needs zero-usage proof, an archive and a separate committed approval.

## Functional requirements

### P1 · CS-151 · Ledger, registry, expand
- REQ-1 [always] The system shall keep one migration ledger in the `schema_migrations` collection. It holds one record per migration ID `<module>.<NNNN>_<slug>`, with:
  - kind (`expand`, `backfill`, `index` or `contract`);
  - owner module and target collection;
  - `schema_v` from and to;
  - state (`planned`, `running`, `paused`, `completed`, `failed` or `blocked`);
  - a fenced attempt;
  - a checkpoint;
  - the counts offered, accepted, completed and rejected;
  - timings and approvals.
- REQ-2 [always] The system shall let only the owning module declare its migrations, in code under `modules/<module>/migrations.py`. The `platform_schema` runner discovers and runs them; there is no ad-hoc script.
- REQ-3 [always] The system shall give every owned document a `schema_v` integer, with missing read as 0. Each collection has one read adapter that upgrades older versions in memory, so callers always see the current shape.
- REQ-4 [unwanted] If an `expand` migration would remove, rename or change the type of an existing field, then the system shall refuse it at registry check time.
- REQ-5 [always] The system shall write documents only with field-level updates in owned writers, never whole-document replacement, so an older binary can never drop fields it doesn't know. A static test fails on any `replace_one`, or on a `find_one_and_replace` without a written exemption.
- REQ-6 [unwanted] If a flag's registry entry names the migrations it requires, and they are not `completed` in that environment, then the system shall refuse to turn that flag on there.
- REQ-7 [always] The system shall adopt the indexes created at app start today as baseline ledger records. They are never rebuilt, and app-start creation keeps working unchanged.

### P2 · CS-152 · Backfill
- REQ-8 [event] When a backfill runs, the system shall process stable keyset windows on `_id` (default 500 documents). Each update is conditional on `schema_v` being lower than the target, and is computed from the current document in one atomic update, so live writes always win.
- REQ-9 [event] When a window completes, the system shall record the checkpoint and the counts under the current fenced attempt. A stale attempt cannot move the checkpoint.
- REQ-10 [event] When the operator pauses a backfill, the system shall stop at the next window boundary and keep the checkpoint.
- REQ-11 [event] When the backfill is resumed, the system shall continue from the checkpoint. A restart is idempotent: 0 duplicates, 0 missed documents and 0 overwrites of newer data.
- REQ-12 [unwanted] If a database health signal crosses its budget, then the system shall pause the backfill by itself and record which signal it was. The signals are operation latency on the probe query, and replication lag where a replica set exists.
- REQ-13 [always] The system shall make writers write the new shape, with the target `schema_v`, from the moment the expand is released, so old readers never miss new data. Readers keep "missing = default" until the contract.

### P3 · CS-153 · Online index
- REQ-14 [event] When an index migration runs, the system shall take these steps:
  1. Record the target query's plan and its examined, returned and selectivity counts before the build.
  2. Build the index with MongoDB's online build.
  3. Verify that it is listed and that no build is in progress.
  4. Record the plan again after the build, showing the intended index used.
- REQ-15 [unwanted] If a build is cancelled or fails, then the system shall drop any partial index, mark the migration `failed` with the cleanup recorded and leave the app's queries on their previous plan.
- REQ-16 [always] The system shall let code depend on a new index only after its migration is `completed`, through the REQ-6 gate or a startup check.

### P4 · CS-154 · Mixed-version contract
- REQ-17 [always] The system shall keep one enum registry for the canonical enums: `security_state`, `age_state`, session `device`, identity provider and token kind.
- REQ-18 [unwanted] If a reader meets an enum value it doesn't know (an old or new app version wrote it), then the system shall treat it as the most restrictive known meaning and log the field and value name without user data. For example:
  - unknown `security_state` means locked;
  - unknown `age_state` means 18+ is not confirmed;
  - an unknown provider means the identity cannot be used to sign in;
  - an unknown `device` means `unknown`.
- REQ-19 [unwanted] If a writer is given a value outside the registry, then the system shall refuse the write.
- REQ-20 [always] The system shall keep API responses additive across versions: no removed or renamed field, and no changed type. This is checked by an OpenAPI diff against T9-C1.

### P5 · CS-156 · Contraction gate
- REQ-21 [unwanted] If a `contract` migration is run without all three of the following, then the system shall refuse it and keep it `blocked`:
  - zero-usage proof: a static scan with 0 code references, 0 runtime reads or writes counted over the observation window, and a consumer registry with no listed consumers;
  - an archive copy of the affected values, with its retention written down;
  - a separate approval record committed under `docs/approvals/` and named by the migration.
- REQ-22 [always] The system shall never let a release rollback reopen or restore contracted data. Restoring from the archive is its own approved operation.

### Control and boundaries
- REQ-23 [always] The system shall run migrations only through the runner. Operators use the command line on preview. Elsewhere, the runner works on its own, with a lease so only one runner is active, when the signed flag `platform.schema_runner` is on for that environment. That flag is on in preview and off in production until the release approval.
- REQ-24 [always] The system shall change only:
  - `backend/modules/platform_schema/` (new)
  - `migrations.py` files and read adapters in owning modules (`identity` here)
  - `backend/modules/platform_flags/registry.py` (the new key and the `requires_migrations` field)
  - one startup hook in `server.py`
  - `backend/tests/`
  - `docs/`
  - Synthetic load data lives only in preview test collections and is dropped afterwards. Watch the MongoDB 1024 open-file limit: at most 2 extra collections at a time.
  - **Scope rulings, 2026-12-04 (on the builder's question):**
    - `platform_flags/cli.py` may change, but only for the REQ-6 hook in `set_rule`. The hook gates turning a flag on; turning off and emergency actions are never blocked.
    - Non-test `modules/identity/*.py` files are in scope for P2 and P4, with minimal edits through the adapter or the enum registry, and each file named in the pocket's freeze.
    - `identity/email_otp.py:104` `replace_one` is exempt from REQ-5: the OTP record is short-lived, expires automatically, has a single writer and carries no mixed-version fields.

## Quality requirements
```
Q-1  Tag: Safety.Isolation
     Scale: count of changed files outside REQ-24
     Meter: git diff --name-only against daca910
     Must: 0
     Plan: 0
Q-2  Tag: Speed.ProtectedBudget
     Scale: p95 ms added to /api/v1/auth/me and the Devices list while a backfill or index build runs
     Meter: 200 timed calls before and during, on a 200,000-document synthetic collection plus the real identity collections
     Must: +50 ms
     Plan: +20 ms (estimate)
Q-3  Tag: Correctness.Resume
     Scale: duplicates + missed documents + overwrites of newer data after pause → write traffic → resume
     Meter: 3 runs compared with an uninterrupted run
     Must: 0
     Plan: 0
Q-4  Tag: Safety.MixedVersion
     Scale: errors or lost fields when the T9-C1 binary and the new binary serve the same database at once
     Meter: old-binary worktree plus the current binary running the Tribe 8 and 9 API flows concurrently
     Must: 0
     Plan: 0
Q-5  Tag: Safety.Restrictive
     Scale: share of unknown enum values that read as the most restrictive meaning
     Meter: a fixture per enum
     Must: 100%
     Plan: 100%
Q-6  Tag: Safety.ContractGate
     Scale: contractions that ran without all three proofs
     Meter: a test per missing proof
     Must: 0
     Plan: 0
Q-7  Tag: Speed.IndexEffect
     Scale: documents examined per returned document for the Devices query on an account with 1,000 sessions, before vs after the index
     Meter: explain("executionStats")
     Must: ≤ 2
     Plan: 1
```
