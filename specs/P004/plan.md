# P004 · S1 · Command receipts

Use God's Plan v5, D-181, D-182, D-194, D-233 and local D-234 and D-235.
Build Guide P004 A through G, Claude Engineering pages 28 and 29 and GPT
Engineering page 7 define the contract. The old command tests are behavioral
examples only. Do not consult or reinstate production code from the first
build. The local P003 parent provides the adapter, role fixtures and 0010.
The integration check also includes 0008 from the epoch branch.

A.A is the scope statement. A.B and A.F are L1 with caps of $38 and $24.
Use isolated PostgreSQL 18 clones. The first predecessor has no key table.
A second fixture has populated data and broad grants. The observed public
column types, unique scope and pending to done transition are compatibility
requirements. No historical implementation is needed to test either case.
Preserve the historical ledger and add the boundary under a new number.
Use transaction-local settings with the P003 actor convention. An indexed
lookup of the current epoch should run once per query. Limit changes to
the command table and its own migration pair. No new runtime dependency.

Next: safe outcome representation, atomic reservation and completion,
request hash binding, concurrent duplicates with an observable barrier,
revoke ordering, cleanup and audit. Phase integration remains gated.

A.G has an L1 cap of $22. Install an additive constraint on results. Allow
an empty acknowledgement for a command without a resource and a single
opaque UUID where the adapter will rebuild the view after authorization.
A test fixture deliberately has no other constraint on JSON. This proves
that the guard works on its own. Retain old receipts for reconciliation.

A.C, A.D and A.E have L1 caps of $32, $24 and $38. Use P003 withActor
for transaction ownership and application roles. The feature supplies its
validated body, operation and local effect. Render
under the caller's current access even on a retry. No route or production
supplier is connected in this slice. Do not call this adapter for sign-in
or revoke. Database time determines expiry. Use PostgreSQL uniqueness and
a subsequent statement snapshot after a waiting insert. Use a third
connection to observe the actual blocking pair before releasing the winner.

Use transaction time for the entire validity comparison and both ends
of a new key's lifetime. A missing row after a conflict is retryable
when the session is still current. Never repeat the effect internally.
The caller supplies P003 withActor, its authenticated context and pool.
P002 R24 permits 8 to 128 ASCII letters, digits, underscores or hyphens.
P002 R46 fixes the database lifetime at 24 hours. Ignore route tuning.
Unify the two key validators when reconciling the P002 branch.
Use relative TypeScript imports in the new ESM source directory and
rewrite their extensions when compiling the API's CommonJS output.

The first combined run hit PostgreSQL 42501 on DELETE. Add 0013 for
the real historical grant gap. Preserve a pre-existing DELETE grant on
rollback. The grant guard checks structure and targets. The numbered
migration ledger still owns the exact policy bodies. Direct manual
policy edits remain out of scope.

### Q-1301, local effects only

Run the two count queries for 500 fresh trials each. Each test checks
one write, even after retry. Each concurrent trial also requires a lock
wait and different transaction IDs. Use the same compiled API, private
PostgreSQL 18 test environment and migration chain as T011. Register
only the two relevant cases repeatedly, leaving their bodies unchanged.

```bash
set -eo pipefail
cd db/test
sed -e 's/after, before, test }/after, before, test as trial }/' \
    -e '/^const db =/i function test(name,fn){if (/^(C replay |E overlapping )/.test(name)) for(let i=1;i<=500;i++) trial(name+" "+i,fn)}' \
    command-retry.test.mjs | node --input-type=module --test-reporter=spec
```

Results are in evidence/P004/overlap.txt. The separate supplier
double-delivery measurement waits for its D-181 implementation.

### A.N and A.O · Supplier event intake

Apply D-181, D-183, D-234 and D-235. L1 caps are $38 and $32. Sources
are the P004 guide lines 1455–1456, REQ-1312 and 1313, Claude Engineering
page 36 and GPT Engineering page 965. P002 R34 and R35 bound the JSON
transport. R42 keeps doubles outside the API. This is an adapter before
any shared JSON parser. A supplier adapter authenticates the exact bytes
and its timestamp, then maps the verified body to eventId, merchant,
kind and ref. The runtime knows no fixture key, provider or test header.

Keep app.provider_inbox. Public catalog types and test behavior define
compatibility with installed ledgers. Add pending_since only for new
accepted events. Clear it on success. Preserve older data and policies.
A restrictive policy cuts off direct access by old runtime roles. Use
narrow functions with fixed search paths and no public execution. The
primary key and unique intake index settle races. Lock the original
before deduplicating conflicting digests. No new worker or remote call.
A recovery caller chooses a single channel and merchant. The API loop
belongs to P002. Measure Q-1304 against the isolated PostgreSQL fixture.

Use P003 withoutActor to supply a single real app_user transaction.
Authenticate outside the pool. Within that transaction create the
savepoint after intake. The callback may perform local writes only.
Finish inside the savepoint. If projection fails, restore that savepoint
and preserve the accepted event. The same code handles one recovery
attempt. Surface storage failure without passing through SQL details.
Use two API connections to observe a live recovery claim. Count the
effect rows independently. A fixture signer is never part of a build
of the production entry point. HTTP routing stays in the owning API unit.

An install with a missing intake index must fail closed. Use an explicit
conflict target to require the existing unique scope. Require the insert
of a new review to return its ID. Verify the shape of pending facts on
write so retry cannot silently coerce a numeric ID. All three failure
modes were reproduced before tightening the migration. An old database
with duplicate historical reviews needs no rewrite.

### A.Q, A.R and A.V · Database and display time

D-183 assigns stored instants to PostgreSQL. JRN-1312 and REQ-1315
give the 18:00 IST example. Verify a live event against the transaction's
timestamp and read it back from another session with a different time
zone. Seed a known timestamp in an isolated fixture, never a process
clock override. Keep India input and output in an isolated presentation
module in the policy package. Validate an exact minute by round-tripping
through Asia/Kolkata. No new dependency or old command implementation.
A.Q and A.R are L1 with caps of $18 and $24. A.V is the one-page usage
contract for the new surface. Preserve prior entry points until cutover.

### A.B · Maintenance dependency of P002-A.L

D-181 moves the periodic call into the API. Keep V-32, V-43 and
P005 REQ-1419. Use the existing expiry index, one security definer,
a statement-time cutoff and 500 locked rows at most. Skip locked rows
so a caller never waits for a contested key. Keep the existing worker
audit category for compatibility, using api as the source and only the
count as detail. No worker login or caller-supplied cutoff. Reject an
upgrade without forced row security. Reverse only the new function and
its two policies. Test the fresh 0011 schema and the populated migration
chain in private PostgreSQL 18. Use one simple query for both the exact
timestamp seed and sweep. Use open transactions for lock and rollback
checks. Apply the lean-context skill and the existing A.B L1 scope.

The private 0015 chain used the existing expiry index with 500 expired
and 9,500 live receipts. P003 lintDb reported the same two findings
before and after reversing 0015. The command actor policy uses an
implicit check and the earlier inbox writer policy is unrestricted.
Migration 0016 below corrects both. See evidence/P004/sweep.txt.

### A.F and A.N · Explicit write policies

The 0015 integration proof found two earlier policy findings. P003
G, K and L, Guide V-29 and D-181 require checks on writes and no
blanket owner access. Follow lean-context and D-234. Keep 0011 through
0015 unchanged. Make the command predicate explicit on writes, including
the separate permissive grant on a new ledger. Scope the inbox owner
policy to API sessions inside the existing three definer routines.
Neither a custom setting nor a caller argument establishes identity. Remove
the blanket policy, refuse deletion and preserve historical duplicates.
Test the new chain in private PostgreSQL 18. Use test-only observers
for the projection and clock fixtures. Repeat only affected receipts.

The migrator is trusted to own DDL and install the routines. Its own
login must not expose supplier data. Require both the app_user login
and the definer role. A direct API query still hits the restrictive
0014 policy. A restrictive owner policy also survives a permissive
historical rule. No custom setting participates in authorization.
CREATE OR REPLACE keeps the recovery routine's owner and grants. Its
returning clause checks that a trigger did not finish the projection
during claim. The reverse migration restores the 0014 SQL claim.
The private fixture provisioner observes the test data separately.

The first India receipt used a frozen predecessor chain, so the two
timestamp plants did not reach the database. Linking 0014 directly
into its private chain caught both. Keep the original output and the
corrected run in evidence/P004/policies.txt. The final policy receipt
reverses only 0016, leaving future numbered migrations alone.
