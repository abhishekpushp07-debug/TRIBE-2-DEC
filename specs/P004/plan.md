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
