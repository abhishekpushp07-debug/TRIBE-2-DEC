# V3 Step 24 (week 5, EARN THE RIGHT TO CHARGE): One sandbox checkout

Engineering p964 + Mission p964. Verbatim.

## ENGINEERING p964
```
try. STEP 24 / WEEK 5 / EARN THE RIGHT TO CHARGE PLAN / 15
One sandbox checkout
Recover one checkout across two devices
Scope for approval
Create pending orders for one web sandbox adapter only. Expose the same
read-only status to the authenticated buyer in React Native. Leave signed
result verification and fulfilment to tickets 25 and 26.
Surface area
POST /v1/checkout-intents accepts quote_id and a buyer-scoped
Idempotency-Key. Recheck readiness, channel, quote expiry, reservation,
accepted revisions and overlapping orders under lock. Commit
purchase_order, checkout_intent and an outbox entry together. The worker
rechecks state, uses a stable merchant reference and records
provider_attempt. A proposed GET /v1/orders/{id} returns only the buyer’s
current result.
Make it fail
Race identical commands from two clients, then use a new key for the same
pending purchase. Drop the provider response after acceptance. Require one
order and reconciliation before any further provider attempt. Forge a
successful redirect. Assert the order is still awaiting_confirmation and no right
exists.
Review and rollback
Return the sandbox request count, redacted correlation trail, pending screens
and rejected cross-account lookup. Disable checkout creation during rollback.
Continue resolving outstanding orders through the same reference and
preserve their history.
L08 / A course receipt that leads back to learning + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 24 / WEEK 5 / EARN THE RIGHT TO CHARGE PLAN / 15
One sandbox checkout
A successful return can still mean
“checking”
The confusing minute
Asha chooses the ₹99 class, confirms its terms and leaves TRY for the test
payment screen. Her browser returns with a success message. TRY shows
“Checking your payment” with the order reference, amount and class name
until it has independent confirmation. No classroom key appears here.
Make uncertainty tolerable
Asha closes the browser and opens the app. She should find the same
pending order, a way to check its status and instructions for a delayed result.
If her seat expires while payment is uncertain, show that fact separately. A
second pay button would make this situation worse.
Founder demonstration
Open checkout on two devices, interrupt one return and refresh the other.
Show one order and one attempted provider operation. Edit the return
address to claim success and confirm no paid access appears. Switch accounts
on the phone and reopen the old link. No order details should survive.
L08 / A course receipt that leads back to learning + Session rules / 997 +
```
