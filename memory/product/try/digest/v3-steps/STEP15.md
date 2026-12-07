# V3 Step 15 (week 3, A USEFUL LESSON): Free enrolment and fair release

Engineering p955 + Mission p955. Verbatim.

## ENGINEERING p955
```
try. STEP 15 / WEEK 3 / A USEFUL LESSON PLAN / 14
Free enrolment and fair release
Serialize the last free admission
Scope for approval
Implement free enrolment, a voluntary waitlist and one expiring promotion
for the occurrence in ticket 14. Keep paid holds and checkout off.
Surface area
POST /v1/batches/{id}/reservations holds a free seat with offer and
Idempotency-Key, without a paid quote. POST /v1/enrolments consumes that
reservation with the reviewed offerRevision, rechecking ownership, eligibility
and expiry. Let one tap drive both steps. Store enrolment, wait_entry,
promotion_offer and a command receipt. Allow one active place per learner
and occurrence. Lock the authoritative capacity row before evaluating
remaining seats and outstanding invitations.
Make it fail
Use two real PostgreSQL sessions against five confirmed places. Race distinct
learner requests and lose the winner’s response. Require one additional
enrolment and an identical retry receipt. Cancel once and race two promotion
workers. Assert one active invitation, one notification effect and no public
access to the queue.
Review and rollback
Show row counts, waiting and accepted screens, negative access queries and
a trace across invitation expiry. Pause automatic invitations during rollback,
preserve existing seats and use a recorded manual recovery decision for any
outstanding promotion.
L19 / Proposing and publishing a class + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 15 / WEEK 3 / A USEFUL LESSON PLAN / 14
Free enrolment and fair release
The sixth place cannot belong to two
people
The moment
Five students have confirmed places in a free workshop. Asha and Dev both
see “One place left” and tap within the same second. The service can give only
one person a confirmed seat. The other should see a clear invitation to join
the waitlist without automatically joining it.
A lost response
Asha loses her signal just after tapping. When the phone reconnects, the
same request should reveal its original result. Show a confirmed place, an
invitation or a current cancellation state. Never ask her to sign up twice to find
out.
Releasing the place
Have the confirmed person cancel. Invite one eligible waiting learner, show
the acceptance deadline and allow a decline. In the demonstration, let two
screens try to accept the same invitation. The founder should see exactly six
places after the final acceptance and no payment screen anywhere.
L19 / Proposing and publishing a class + Session rules / 997 +
```
