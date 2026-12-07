# V3 Step 23 (week 5, EARN THE RIGHT TO CHARGE): The last paid seat

Engineering p963 + Mission p963. Verbatim.

## ENGINEERING p963
```
try. STEP 23 / WEEK 5 / EARN THE RIGHT TO CHARGE PLAN / 15
The last paid seat
Serialize expiry, promotion and late
success
Scope for approval
Extend the existing six-seat allocator to paid reservations. Reuse waitlist
ordering and clock control from ticket 15. Model late verified success as a test
input pending the trusted integration in ticket 25.
Surface area
POST /v1/batches/{id}/reservations takes offer, quote_id and a learner-scoped
Idempotency-Key. Under a batch lock, expire holds, honour promotions and
check buyer, quote and revision. Bind one seat to that quote until the earlier
deadline. Return reservation and expiresAt. POST /v1/enrolments binds
reservation and offerRevision to the owner, returning awaiting_payment.
Recheck quote and hold at checkout. Track unresolved attempts past expiry.
Make it fail
Start with five confirmed seats. Race two reservations, retry each and move
database time to the winner’s expiry. Advance the queue, confirm the
replacement, then inject duplicate verified success for the original order.
Require six places, zero additional grants and one remedy keyed to that
order.
Review and rollback
Provide a lock timeline, eligibility queries and both learner screens. Suspend
new paid holds during rollback. Keep expiry, case handling and free
enrolment operational while draining older reservations.
L23 / Free and paid enrolment + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 23 / WEEK 5 / EARN THE RIGHT TO CHARGE PLAN / 15
The last paid seat
A countdown must mean the place is really
held
The last place
Five learners already have confirmed seats. Asha and Vikram both see one
available place and request it together. Only the winner should see a
reservation expiry and a way to continue. The other learner gets a waitlist
choice, with no request for payment.
When the clock runs out
Asha begins checkout, loses signal and misses her deadline. Vikram has since
accepted the released place. When Asha returns, show the status of her
payment attempt and a way to follow it. If money is later confirmed, a named
support case must track the remedy. Never force her to pay again to ask for
help.
Founder demonstration
Set both phones to the wrong time. Release the held seat and admit Vikram.
Deliver the same late success twice. Show six occupied places, a single case
for Asha and a private status screen that explains what she should expect
next.
L23 / Free and paid enrolment + Session rules / 997 +
```
