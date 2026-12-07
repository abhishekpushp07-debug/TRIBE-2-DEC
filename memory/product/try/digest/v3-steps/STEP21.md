# V3 Step 21 (week 5, EARN THE RIGHT TO CHARGE): Teacher approval to sell

Engineering p961 + Mission p961. Verbatim.

## ENGINEERING p961
```
try. STEP 21 / WEEK 5 / EARN THE RIGHT TO CHARGE PLAN / 15
Teacher approval to sell
Keep seller decisions specific to their
channel
Scope for approval
Implement teacher readiness for one web sandbox route. Record acceptance
of the exact seller terms and show the server-selected review action. Keep
production sales, collection and payout disabled.
Surface area
Read GET /v1/me/earning-readiness?channel=web from the web studio.
Request the matching native channel in app settings. Use
seller_terms_acceptance, beneficiary_ref, partner_review and
seller_restriction. Resolve creator, role and route on the server. Accept terms
through a proposed POST /v1/me/seller-terms with a revision and
idempotency key. Save a restricted reference to partner evidence.
Make it fail
Delay a positive review, suspend the teacher, then release the stale response
twice. Require canDraft true, canSell false and a current decision revision.
Replay someone else’s return token. Assert no personal verification details or
readiness state cross accounts. Test a different distribution channel under the
same creator.
Review and rollback
Provide the studio captures, denied request, audit history and a redacted
partner exchange. Disable onboarding starts if checks fail. Keep prior
decisions, terms receipts and any existing obligations readable by authorized
staff.
T02 / A channel decision for every offer + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 21 / WEEK 5 / EARN THE RIGHT TO CHARGE PLAN / 15
Teacher approval to sell
Farah can prepare a class while review is
pending
The teaching problem
Farah has already recorded her sound lesson. She wants to offer a small paid
workshop next month. In her studio, show separate answers to “Can I
prepare the course?”, “Can I take payments here?” and “Can I receive a
payout?” Each answer should identify the next action or who is reviewing it.
Where review happens
Show the terms and the party receiving proceeds. Send sensitive verification
through the approved partner flow. On return, restore the draft and display
the last verified decision. A delayed review should never push Farah to upload
identity documents into an ordinary support case.
Founder demonstration
Simulate approval for web testing only and check the native app separately.
Pause Farah’s selling permission while a partner response is in flight. When
the older result arrives, confirm the paid button stays unavailable, the draft
survives and an existing learner can still open an eligible free lesson.
T02 / A channel decision for every offer + Session rules / 997 +
```
