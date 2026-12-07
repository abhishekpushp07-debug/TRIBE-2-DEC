# V3 Step 04 (week 1, ACCESS BOUNDARIES): A database isolation rehearsal

Engineering p944 + Mission p944. Verbatim.

## ENGINEERING p944
```
try. STEP 04 / WEEK 1 / ACCESS BOUNDARIES PLAN / 13
A database isolation rehearsal
Inspect row policies through the actual
application pool
Review existing enforcement
Run this check against every protected relation introduced in tickets 01–03.
Inspect pg_class for enabled and forced row security. Verify the runtime role
owns no protected table and lacks superuser and BYPASSRLS privileges.
Include separate worker permissions where applicable.
Write the failing fixture
Limit the integration pool to one connection. Alternate principals A and B over
commits, rollbacks and exceptions, recording pg_backend_pid(). Omit context
on the next transaction. Expect no private reads and zero cross-owner
updates. Test a forged subject, expired session and an attempted insert for
another owner.
Correct the adapter
Check out one connection, begin a transaction and bind verified session
context with transaction-local set_config. Resolve current subject and expiry
against trusted records. Cover reads with USING and writes with WITH
CHECK. Always finish or roll back before release. Discard unusable
connections.
Evidence
Provide the role query, policy inventory, failing and passing transcripts,
connection IDs and query plans. Revert faulty adapter changes with protected
routes closed. Never disable row security as a fallback.
T32 / Administrator and reviewer access + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 04 / WEEK 1 / ACCESS BOUNDARIES PLAN / 13
A database isolation rehearsal
Two browsers and one deliberately busy
server
A failure a normal demo misses
A learner closes a private review screen just as a second learner refreshes
their own. The server may reuse one database connection for both requests.
A tidy sign-out on the first phone tells us very little about what that server
remembers.
The exercise
Put “Blue notebook” in one fictional answer and “Orange notebook” in
another. Ask the engineer to restrict the test server to one connection. Open
both accounts in separate browsers. Alternate the requests rapidly, then
interrupt the first student’s save halfway through.
Expected experience
Each learner can reopen and edit only their own answer. A request without a
valid identity receives no private text and cannot modify either answer. A
failure leaves the original confirmed version available.
Decision in the room
Require the engineer to show that the same connection handled both
students. Repeat after a forced error. If either phrase reaches the wrong
screen, stop before adding creator permissions.
T32 / Administrator and reviewer access + Session rules / 997 +
```
