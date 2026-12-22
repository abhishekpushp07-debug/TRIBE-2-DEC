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

## Tests

In db/test/command-keys.test.mjs

- R1: B fresh key storage enforces scope and permits independent accounts and operations
- R1: B invalid key fields and unverified outcomes cannot open a receipt
- R2: F current actor and epoch are mandatory despite broad historical grants
- R3: B only a pending key can be completed and only expired keys removed
- R4: B rollback refuses populated fresh storage and removes an empty installation
- R4: B an upgrade and its reversal retain the same populated relation
