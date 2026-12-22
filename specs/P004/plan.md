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
