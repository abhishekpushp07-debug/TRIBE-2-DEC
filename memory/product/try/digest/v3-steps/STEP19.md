# V3 Step 19 (week 4, DELIVER THE LEARNING PROMISE): Private practice and a second attempt

Engineering p959 + Mission p959. Verbatim.

## ENGINEERING p959
```
try. STEP 19 / WEEK 4 / DELIVER THE LEARNING PROMISE PLAN / 15
Private practice and a second attempt
Link private assessment to immutable
attempts
Scope for approval
Implement one practice exercise, assigned instructor feedback and a retry.
Keep examination engines, rankings and certificates outside this beta change.
Surface area
POST /v1/assignments/{id}/attempts binds the submitted draft revision,
scoped uploaded asset and intent to the authenticated enrolment. Add
attempt, feedback_revision and completion_evidence. Use a proposed
instructor-only POST /v1/attempts/{id}/feedback action. GET
/v1/enrolments/{id}/completion reports outstanding requirements under the
accepted rule version. Update the exercise, teaching review queue and
progress card.
Make it fail
Submit concurrently from two clients with one intent. Require a single receipt.
Replace the draft, then deliver feedback against the original attempt. Check
the second attempt remains unreviewed and an unrelated learner receives no
asset metadata. Repeat while the instructor’s assignment expires. Require
zero feedback writes after permission ends.
Review and rollback
Return the exact role-policy query, transition rows, replayed command result
and visible waiting state. Disable new reviews before reversing the migration.
Keep private submitted evidence recoverable and preserve the existing lesson
bookmark without falsely declaring completion.
L37 / Attendance and course completion + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 19 / WEEK 4 / DELIVER THE LEARNING PROMISE PLAN / 15
Private practice and a second attempt
The second recording deserves its own
feedback
A first try
Asha records two short readings after her sound lesson. She sees the selected
draft, intended instructor and what the reviewer can do with it. Include a
quick playback check before submission. Nothing leaves private practice until
she presses Submit. On a lost connection she can recover a receipt or retry
the same attempt.
The teaching response
The instructor writes, “Move the phone a hand’s width away and repeat the
final sentence.” Asha can compare that exact note with the earlier take and
record another version. Show which attempt has feedback and which is still
awaiting review.
The founder’s test
Open the class on another learner’s account. No filename, recording or
feedback should appear. Return to Asha and verify the first response remains
readable after resubmission. Playing the lesson to its final frame cannot turn
a missing practice review into a completed outcome.
L37 / Attendance and course completion + Session rules / 997 +
```
