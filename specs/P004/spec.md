# P004 · One result for a retried command

## A.A · Scope

A signed-in member repeats an operation after losing a reply. The server
must recognize the same request without repeating its local effect.
A different account can independently use the same key. Different input
on a live key is a conflict. Replays use a stable reference and rebuild
the current representation under current access. The effect, receipt
and any required audit record commit together.

D-181 keeps local writes in one transaction. H through M wait for a real
remote supplier. D-182 leaves sign-in with its consumed challenge. Revoke
must store its result before the epoch moves. A generic post-effect
finalizer cannot perform that transition. D-234 requires a new implementation.
The old migrations are immutable history. A new migration must preserve
a populated ledger and be testable without the old command engine.

## A.B and A.F · Authenticated key storage

- R1. Store one row per actor, operation and key with an opaque row ID,
  request hash, state, status code, safe reference, creation and expiry.
  Reject duplicate scope, empty operation or key and an invalid digest.
  Require a unique scope index and an expiry index. The API can start
  a pending row with no saved result.
- R2. Force row security. Require the canonical bound actor and its
  current positive epoch on reads and writes even if another policy
  would allow access. Refuse an absent, stale, unknown or malformed
  binding. Never let another actor read, change or remove a receipt.
- R3. A pending row can finish once. A completed row cannot be changed.
  Its scope, digest and validity window cannot be rewritten on completion.
  The API can remove an expired key only. Cleanup by the future API loop
  remains separate.
- R4. Upgrade in place. Preserve existing grants, index data, unrelated
  policies and receipts across rollback and reapplication. Rollback of
  a fresh installation refuses to discard any receipt.

## A.G · Stored outcome

- R5. New outcomes can contain no reference, an empty acknowledgment or
  a single opaque resource ID in canonical lowercase UUID form. Accept
  no other fields, nested objects, arrays, token strings or links.
  Preserve earlier outcomes in place without validating the entire table.
  A reader must independently validate every old outcome before replay.
  A downgrade must remove this constraint alone.

## A.C, A.D and A.E · One committed effect

- R6. Hash the accepted JSON body with SHA-256. Sort object keys at every
  depth, retain array order and reject non-JSON input without invoking
  properties. Accept up to 64 nested containers. Reject cycles.
- R7. An authenticated local operation claims its own key before the
  effect. Store the result on the same connection. Return the original
  success code and render the reference again under current permissions
  on every replay. Fail closed on malformed historical data. A callback
  failure or lost finalization rolls the transaction back.
- R8. Accept only 8 to 128 ASCII letters, digits, underscores and hyphens.
  Use 24 hours of database time regardless of caller settings. A live key with
  a different digest returns 409 IDEMPOTENCY_CONFLICT. A pending receipt
  returns 202. An expired key is replaceable without a cleanup job.
  Reject stale epochs even for replays. Scope keys to actor and operation.
- R9. Observe a waiting second connection on the first writer. Record
  distinct transaction IDs, a single local write and replay after commit.
  When the first transaction aborts, allow the waiter to claim the key.

- R10. Upgraded ledgers can lack permission to reclaim an expired key.
  Add this grant only with forced row security and the two restrictive
  policies from 0011 in place. Reject missing or misdirected protections.
  Reverse only grants issued by this upgrade.

## Tests

In db/test/command-keys.test.mjs

- R1: B fresh key storage enforces scope and permits independent accounts and operations
- R1: B invalid key fields and unverified outcomes cannot open a receipt
- R2: F current actor and epoch are mandatory despite broad historical grants
- R3: B only a pending key can be completed and only expired keys removed
- R4: B rollback refuses populated fresh storage and removes an empty installation
- R4: B an upgrade and its reversal retain the same populated relation

In db/test/command-references.test.mjs

- R5: G allow only an empty acknowledgement or one canonical resource ID
- R5: G old data survives upgrade and downgrade but new unsafe writes fail

In db/test/fingerprint.test.mjs

- R6: D canonical JSON sorts nested keys and preserves array order
- R6: D non-JSON values and executable properties cannot become accepted input
- R6: D proxies are rejected before any trap runs
- R6: D repeated references work but cycles and nesting beyond 64 fail

In db/test/command-retry.test.mjs

- R7: C replay renders the same resource under current access
- R7: C failed render and lost finalization leave no effect or key
- R7: C old noncanonical references are never passed to a renderer
- R8: D conflicting requests and invalid keys cannot run the effect
- R8: D current account and operation own the outcome
- R8: D pending waits and expired keys can be reused immediately
- R9: E overlapping requests commit one effect and replay it
- R9: E a waiting request executes after the leader rolls back

In db/test/command-expiry.test.mjs

- R10: C expiry removes only the current actor’s expired keys after upgrade
- R10: C expiry preserves an existing delete grant across rollback
- R10: C expiry refuses missing or misdirected row protections
