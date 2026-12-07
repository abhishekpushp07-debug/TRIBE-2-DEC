# V3 Step 29 (week 6, MAKE MONEY AND ACCESS AGREE): Settlement and seller readiness

Engineering p969 + Mission p969. Verbatim.

## ENGINEERING p969
```
try. STEP 29 / WEEK 6 / MAKE MONEY AND ACCESS AGREE PLAN / 16
Settlement and seller readiness
Reconcile three sources before preparing a
payout
Intake
Use POST /v1/operations/reconciliation-runs under an assigned finance role.
Index statement_import by provider account, report identity and digest. Link
immutable settlement_line records to verified collections and bank entries
through explicit allocation rows. Preserve revised reports alongside the
original imports.
Test the mismatch
Seed 59,400 paise gross, 3,000 returned and 2,400 in documented
deductions. A 53,000-paise deposit must leave 1,000 unresolved. Reimport the
same report and demand an unchanged exception. Add a second verified
deposit of 1,000 and prove both allocations close against 54,000.
Seller decision
Apply the approved allocation policy separately from bank matching. GET
/v1/me/payables separates held, available and pending transfer. A changed
beneficiary or reversed sale must invalidate earlier approval. Recompute the
batch digest before any sandbox dispatch. Require independent approval and
one stable transfer reference.
Evidence and rollback
Return reconciliation totals, exception history and a rejected stale approval. If
matching breaks, disable transfer preparation, retain imports and rerun the
affected period in isolation. No live payout belongs in this ticket.
T05 / The month in which money actually arrives + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 29 / WEEK 6 / MAKE MONEY AND ACCESS AGREE PLAN / 16
Settlement and seller readiness
What does “earned” mean on the teacher’s
screen?
The question after class
All six learners paid ₹99. A teacher expects ₹594 in the bank. One learner
received a ₹30 partial refund. The provider statement also shows ₹24 of
deductions in this example. Those figures explain a possible ₹540 incoming
deposit. A creator agreement still determines the teacher’s share.
Read the statement together
Show gross collections, confirmed returns and each documented deduction.
Mark amounts held for review separately from amounts cleared for the
teacher. Reserve “Paid” for a verified outgoing transfer with its own reference.
An incoming platform deposit answers a different question.
Introduce a discrepancy
Give finance a deposit of ₹530. Flag the unexplained ₹10 without charging it
to the teacher. Look for a missing adjustment or a second deposit. Keep
unaffected, independently reconciled earnings visible.
Founder check
Correct the statement during approval. Require a fresh review of the changed
instructions and proof that the original amount was never sent.
T05 / The month in which money actually arrives + Session rules / 997 +
```
