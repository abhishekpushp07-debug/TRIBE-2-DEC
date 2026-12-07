# V3 Step 16 (week 4, DELIVER THE LEARNING PROMISE): Equipment and protected room entry

Engineering p956 + Mission p956. Verbatim.

## ENGINEERING p956
```
try. STEP 16 / WEEK 4 / DELIVER THE LEARNING PROMISE PLAN / 14
Equipment and protected room entry
Issue a room-scoped listening credential
Scope for approval
Implement a local equipment check and a listen-only entry route for the small
teaching room. Reuse the existing enrolment and occurrence. No gallery,
broadcast or recording changes.
Surface area
POST /v1/occurrences/{id}/room-entry takes intent and deviceSession. Derive
the learner from current authentication. Check the enrolment, opening
window, occurrence generation and removal state. Store room_visit and a
short-lived participant lease. Return a scoped provider credential with
publishing disabled. Optional POST /v1/support/device-checks accepts coarse
result codes without recordings or hardware identifiers.
First failing test
Attempt to reuse a route after cancellation. Race a credential request with a
revoked seat and repeat after account switch. Confirm the other actor cannot
join. Simulate a denied microphone, late permission callback and failed
provider request. Require an honest retry screen without enabling local
capture.
Proof and retreat
Return redacted grant assertions, native and web state captures, executable
authorization results and the active visitor count. Disable fresh entry on
uncertain provider behavior while preserving safe departure and the
missed-class recovery record.
V03 / The stage and the audience + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 16 / WEEK 4 / DELIVER THE LEARNING PROMISE PLAN / 14
Equipment and protected room entry
Joining a class should begin quietly
The learner’s concern
Sana is on a shared bus and wants to listen before speaking. The equipment
screen offers a local speaker test, headphone advice and optional camera and
microphone checks. She can join quietly when the class allows listening.
Declining microphone access should never cause a surprise camera request.
A changed circumstance
A phone call interrupts her local check. Her earphones disconnect. Show a
visible output warning and let her retest before continuing. Keep the native
device prompt separate from the instructor’s permission to speak. A
successful test has no effect on whether she has a place.
Founder demonstration
Open a real test room with two synthetic learners under approved conditions,
or clearly label a local simulation. Paste the private route into another account
and try an expired seat. Both should fail safely while the enrolled learner can
still hear the instructor and leave immediately.
V03 / The stage and the audience + Session rules / 997 +
```
