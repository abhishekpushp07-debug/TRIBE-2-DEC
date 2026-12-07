# V3 Step 06 (week 2, CATALOGUE AND RELEASES): Independent product controls

Engineering p946 + Mission p946. Verbatim.

## ENGINEERING p946
```
try. STEP 06 / WEEK 2 / CATALOGUE AND RELEASES PLAN / 13
Independent product controls
Enforce product decisions at the final
reversible step
Prepare the denial
Seed policy revision eleven with a test checkout available. Hold one request
before provider handoff. Commit a scoped disable at revision twelve and
resume the request. Expect zero new provider operations. An already
authorized payment still passes through a separate reconciliation path.
Control plane
Use POST /v1/staff/features/{id}/disable with incident_ref, scope and
expected_revision. Require an authorized operator. Persist product, action,
channel, audience and revision in feature_decision with a unique scope
revision. Commit the propagation outbox row alongside the change.
Decision points
Return only current effective actions to clients. Re-evaluate on the server
before commercial work and again in queued handlers. Keep view, sale,
renewal, restore, job dispatch and reconciliation independently testable.
Missing permission closes a new sale. No feature flag creates an entitlement.
Demo packet
Show a stale-device rejection, existing receipt lookup, confirmed learner entry
and worker acknowledgements. Compare affected and unaffected product
snapshots. Restore service through a reviewed superseding revision after
resolving pending external attempts. Record who may approve a subsequent
commercial reopening.
T35 / Release and regression checks + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 06 / WEEK 2 / CATALOGUE AND RELEASES PLAN / 13
Independent product controls
Close a checkout without cancelling the
class
The incident
A payment provider starts returning uncertain results for course orders. A
tutor has six learners due in ten minutes. The founder needs to pause new
sales while confirmed students continue to their room and an earlier buyer
can inspect a pending receipt.
The operator view
Show separate rows for viewing, starting a sale, renewing a membership,
restoring prior purchases and background processing. Label the product,
distribution channel, affected group and last confirmed change. Before
applying a pause, describe exactly who will lose which action.
Student wording
A new customer sees “New purchases are paused.” A previous customer sees
their actual order status and a support route. No invitation to pay again
should replace an unresolved receipt. An unrelated approved episode sample
remains available.
What to demand
Simulate the pause with a checkout open on an old phone. Show the rejected
new attempt, continued room entry and background reconciliation. Keep the
recurring club closed during the demonstration.
T35 / Release and regression checks + Session rules / 997 +
```
