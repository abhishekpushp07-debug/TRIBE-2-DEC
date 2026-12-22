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

## A.N and A.O · Verified supplier events

- R11. Store verified events once per channel, merchant and event ID.
  Save the SHA-256 digest of the signed bytes, database time and only
  the normalized event kind and opaque resource reference. No raw body,
  payment fields, signature, token or secret may be persisted or logged.
  Identical repeats have no effect. Keep one review record per conflicting
  digest. Never replace the original facts or expose them to a duplicate.
- R12. An empty schema and an installed ledger must both work. Preserve
  historical IDs, states, timestamps and policies through downgrade and
  reapplication. Force row security. Deny direct API and legacy worker
  table access. Permit the single API login to call only the scoped event
  routines. Refuse rollback that would discard evidence or pending work.
- R13. Preserve exact bytes up to 65,536 bytes. Use the configured
  channel and merchant. Let the supplier-specific verifier check the
  signature and freshness before decoding UTF-8 or parsing JSON. Reject
  unverifiable data and a mismatched merchant. Return only frozen,
  validated identity fields, a digest and two narrow facts. Never let
  the signer or caller change the bytes used for the digest or parse.
  The test signer and mock merchant exist in tests only.
- R14. In one transaction insert evidence before projecting local changes.
  Roll back only the projection on failure and commit the accepted row
  for later recovery. Do not project duplicates or conflicts. Confirm
  HTTP success only after a committed receipt. On intake failure return
  a retryable failure without exposing the body or internal diagnostics.
- R15. A recovery attempt selects one pending event in its configured
  scope. Exclude historical, already applied and review rows. Concurrent
  retries cannot process the same row. Never use webhook data as proof
  of payment or as authorization for access to a resource.

## A.Q and A.R · Clock and presentation

- R16. Save real delivery times as timestamptz using transaction time.
  Distinct database time zones must read the same instant. Tests set
  their own timestamps directly. A route never chooses the server clock.
- R17. Convert a valid modern Indian wall minute to a UTC instant and
  project instants back to YYYY-MM-DD HH:mm IST at the display boundary.
  Handle leap years and date and year changes without local machine
  defaults. Reject impossible dates, offsets, seconds and invalid instants
  with a fixed error that includes none of the submitted text.

## A.B · Expired receipts for the P002-A.L loop

- R18. Sweep across accounts as app_user with a fixed, no-argument
  function. Delete up to 500 unlocked receipts per call, oldest expiry
  first, using the existing expiry index. Include the exact statement
  timestamp. Keep live keys replayable. Skip writers without waiting.
  Return the integer count, including zero. Expose no row contents.
- R19. Append one idempotency.sweep audit with only the deleted count
  for each nonempty batch. A missing audit or transaction rollback
  keeps the original keys. Concurrent calls must not count a key twice.
- R20. Require forced row security on receipts and audit history. Give
  the owner access only to expired receipts and the narrow audit insert.
  Fix the function search path, grant execution only to the API among
  runtime roles and leave direct permissions untouched. Downgrade and
  reapply on a populated installation without disturbing data or grants.

## A.F and A.N · Forced policy checks after 0015

- R21. Every command write must pass the explicit actor and epoch
  check, identical to read visibility. An absent, stale or different
  actor cannot write. Preserve the restrictions on a fresh ledger and
  untouched grants on an upgrade. Require a clean P003 policy inventory.
- R22. A migration login has no direct access to event data. Allow
  the API to record, deduplicate, review, claim and finish through
  the three existing routines. A direct runtime or migrator statement
  cannot gain that access by setting an operation marker. Never grant
  deletion or let an insert impersonate a completed projection.
- R23. Preserve forced row security and data in both directions.
  Restore the exact 0015 policies and function settings on downgrade.
  Accept repeated installation after rollback. Keep the sweep available.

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

In db/test/inbox.test.mjs

- R11: N independent scopes have one original and one review per changed digest
- R11: N malformed identifiers and unverified facts cannot enter storage
- R12: N direct access is closed on upgrade and rollback preserves older evidence
- R12: N an empty fresh install reverses but populated or pending data cannot be lost
- R15: N only new pending events can be claimed once in their own scope
- R12: N only the API can call scoped event functions with a fixed search path
- R15: N a failed event rotates behind the next pending event
- R11: N a missing identity index cannot authorize duplicate writes
- R11: N suppressed review evidence cannot receive a confirmation
- R15: N recovery requires exactly two string facts

In db/test/webhook.test.mjs

- R13: O signed bytes yield a frozen receipt with only scoped facts
- R13: O authenticity and freshness precede JSON and supplier decoding
- R13: O invalid headers and body sizes never reach authentication
- R13: O signed malformed JSON and invalid UTF-8 never reach decoding
- R13: O a mutable caller or authenticator cannot change the signed snapshot
- R13: O merchant scope and all five identifiers are mandatory
- R13: O adapter failures and malformed facts fail closed

In db/test/inbox-flow.test.mjs

- R14: N accepted applies once and review cannot change the first result
- R14: N failed projection leaves durable evidence and no partial changes
- R14: N no success on intake error or failed commit
- R15: N recovery holds its row until its projection commits
- R13: O no forged or mismatched event can reach local effects
- R11: N competing deliveries leave one effect and one review per digest
- R14: N a missing finish rolls back local changes before retry

In db/test/india-time.test.mjs

- R17: R an Indian evening is stored at 12:30 UTC and displayed at 18:00 IST
- R17: R Indian midnight crosses year and leap-day boundaries
- R17: R only exact valid calendar minutes and instants are accepted
- R16: Q event time is database time across two session zones

In db/test/command-sweep.test.mjs

- R18: B sweep expires at the statement deadline across actors
- R18: B sweep takes the oldest 500 and skips locked writers
- R19: B competing sweep transactions own disjoint audited batches
- R19: B a failed or suppressed audit preserves every receipt
- R20: B only the API can call the fixed sweep and direct access stays narrow
- R20: B sweep requires forced security on both tables
- R20: B installed receipts and grants survive sweep rollback and reapplication

In db/test/receipt-policies.test.mjs

- R21: F the integrated inventory is clean and actor writes match reads
- R21: F fresh command policies require a current actor on each write
- R22: N the migrator cannot read or change supplier data outside API routines
- R22: N only intake, recovery and finish may use the corresponding event writes
- R23: N rollback restores the previous policies and pending work survives
- R22: N a permissive legacy policy cannot restore direct owner access
