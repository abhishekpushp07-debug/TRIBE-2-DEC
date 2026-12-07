# V3 Step 25 (week 5, EARN THE RIGHT TO CHARGE): Signed payment evidence

Engineering p965 + Mission p965. Verbatim.

## ENGINEERING p965
```
try. STEP 25 / WEEK 5 / EARN THE RIGHT TO CHARGE PLAN / 15
Signed payment evidence
Authenticate delivery before deriving
payment state
Acceptance boundary
Implement one proposed POST /v1/webhooks/payments/{channel} adapter in
NestJS for the approved test connector. Preserve the exact request bytes for
signature verification in memory. Reject an invalid signature before accepting
the event. Identify the expected merchant account from protected
configuration.
Durable intake
Insert provider_inbox under a unique channel, merchant and event identifier.
Record a digest and enqueue reconciliation transactionally. A repeated
identifier with another digest requires review. Acknowledge accepted delivery
only after commit. Return a retryable failure if persistence fails.
First failing test
Replay a signed capture with distinct delivery IDs and then an older failure.
Require one verified collection keyed by provider payment identity. Compare
order, environment, amount, currency and merchant against authoritative
status. A changed amount of 9,899 paise must never fulfil a 9,900-paise order.
Simulate status lookup timeout and delayed recovery.
Review and reversal
Export a redacted event sequence and comparison result. Pause projection if
ordering fails, continue durable intake and reconcile through the test
connector. Hand verified payment evidence to ticket 26 without issuing access
here.
T06 / One owner across several payment channels + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 25 / WEEK 5 / EARN THE RIGHT TO CHARGE PLAN / 15
Signed payment evidence
When the bank and the browser disagree
One worried buyer
Dev’s bank simulator shows ₹99 collected, his checkout tab says “Cancelled”
and the class starts soon. The instructor cannot decide whether to admit him
from a screenshot. Keep his order visible with a payment reference and the
time of the next check.
What the receipt should say
Use “Checking with the payment provider” until TRY has matching evidence. A
late cancellation message cannot undo an already verified collection on its
own. If the provider cannot confirm the amount, explain that support will
reconcile the order. Suppress a second payment attempt.
The seat is a separate question
The last seat may have expired while the payment was being checked.
Acknowledge money received separately from entry to the room. Keep a
remedy visible if the seat went elsewhere.
Founder challenge
Deliver the same success message three times, then an older failure. Show
one verified payment and no automatic admission. Repeat with the amount
changed by one paisa and show a review case.
T06 / One owner across several payment channels + Session rules / 997 +
```
