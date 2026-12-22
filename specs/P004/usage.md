# P004 · Calling the local command and supplier adapters

This is the contract every later feature uses. A route calls `command` and
`answer` from `apps/api/src/commands.ts`: they bind the functions below to
the API's pool, the session's actor and the error catalogue. A route that
finds its own domain refusal, such as a second open request, throws inside
the effect. Nothing is stored, not even the receipt, and the route answers.
Work for the worker goes through `enqueue` in the same transaction.

## A signed-in member changes a local resource

Use `runLocal` from `apps/api/src/receipts/api.ts`. Supply a pool, the
P003 `withActor` function and the context created by `resolveContext`
from a verified server session. The request contains a constant operation,
the P002 key and the validated JSON body. Include every effect-bearing
field and any parent resource ID in the body. The route owns authorization.

1. Validate the header as 8 to 128 ASCII letters, digits, underscores
   or hyphens. Missing and invalid keys return 400. Never echo the key.
2. The effect receives the transaction client. Write local state and
   its audit through that client. Return a 2xx status with `ref` set
   to `{}` or `{id}` for one canonical lowercase UUID. No network I/O.
3. Render from the reference after checking current permissions on every
   call. Handle a missing, hidden or deleted resource explicitly. Publish
   the result only after commit. Forward the replay flag to the route.
4. Reusing a live key with different input returns 409. A pending result
   returns 202. Store and compare instants using database time. Replays
   preserve the original 24-hour deadline. After expiry, a domain rule
   must still prevent duplicate purchases or grants.

Sign-in uses its consumed challenge. Revoke must finalize before moving
the epoch. Neither operation uses this generic post-effect finalizer.

## The API removes expired commands

Use `select app.sweep_expired_commands()` once per P002-A.L transaction
with `withoutActor`. After commit, a count of 500 allows another batch.
Check shutdown first. A smaller count ends this pass. Locked rows stay
for a later attempt. PostgreSQL chooses the cutoff and writes one
`idempotency.sweep` audit per nonempty batch with only the count in
`detail.deleted`. A failed transaction rolls back both changes.

## A supplier sends an event

Use `receive` from `apps/api/src/receipts/intake.ts` before ordinary JSON
parsing. Pass the pool and P003 `withoutActor`. The server chooses a
registered endpoint. Pass the exact bytes and signature from the request.

- The source checks signature and freshness using protected configuration.
  Only then does it decode the validated merchant, event ID, event kind
  and opaque reference. Retain the digest and those facts. Never log raw
  bytes, signature, tokens or payment data.
- Project local changes inside the supplied transaction. A 200 confirms
  recorded evidence. The projection can still be pending. A matching
  delivery is a duplicate. Changed bytes require review. A 503 requests
  a retry. A 400 rejects unverified input.
- Call `recover` once per scheduled attempt for each trusted endpoint.
  An empty queue ends that attempt. A failed projection rotates behind
  other pending work. A failed transaction needs another attempt.
- A notification cannot grant access or confirm settlement on its own.
  Reconcile with the provider outside this transaction before authorizing
  money or entitlement changes. Follow D-181 for any remote dispatch.

## Indian display time

Use `fromIST` and `formatIST` from `packages/policy/src/presentation/india.ts`
only at the input and display boundary. For example, `2026-12-08 18:00`
maps to `2026-12-08T12:30:00.000Z`. Store that instant in a timestamptz
column. Show the user `2026-12-08 18:00 IST`. Reject invalid minutes
without disclosing their submitted contents.
