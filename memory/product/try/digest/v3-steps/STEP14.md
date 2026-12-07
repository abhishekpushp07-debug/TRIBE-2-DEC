# V3 Step 14 (week 3, A USEFUL LESSON): The first six-seat batch

Engineering p954 + Mission p954. Verbatim.

## ENGINEERING p954
```
try. STEP 14 / WEEK 3 / A USEFUL LESSON PLAN / 14
The first six-seat batch
Make the schedule revision authoritative
Scope for approval
Create a six-seat batch and one dated occurrence tied to ticket 13. Support
preview, a confirmed schedule, an explicit time change and cancellation.
Leave actual room transport to ticket 16.
Surface area
Use POST /v1/batches/{id}/schedule-preview with Asia/Kolkata, local start,
minutes and weeklyCount of one. POST /v1/batches/{id}/schedule-revisions
commits that scoped preview with the expected version and operation key.
Store batch, occurrence, occurrence_revision and the reminder outbox. Index
batch and due time. The join link resolves server-side to the current
authorized occurrence.
Make it fail
Assert that 18:00 IST becomes 12:30 UTC on the same date. Race two
schedule edits, deliver the old reminder after cancellation and try the join
reference from another account. Require one accepted revision, a safe stale
response and zero usable credentials.
Review and rollback
Supply the clock fixture, row history, conflict output and both clients’
cancellation screens. Disable new schedule edits if temporal validation fails.
Keep cancellation and existing learner notices operational. Rehearse the
inverse migration against preserved occurrence references.
L04 / A syllabus that survives a batch change + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 14 / WEEK 3 / A USEFUL LESSON PLAN / 14
The first six-seat batch
Put an exact time behind the class promise
The instructor’s calendar
Farah offers a single forty-minute class for six people at 6 pm on Friday, 12
February 2027, in India. Show the complete date and IST to the instructor
before confirmation. A learner travelling abroad can see the equivalent local
time alongside the published time.
What the seat includes
Display the maximum class size, planned feedback turn and cancellation
terms. A signed-in learner with an eligible seat will see a private route to the
room at the permitted time. Public visitors may see the schedule without
receiving a room credential or enrollee list.
The rehearsal
Have Farah move the class by one hour. Reopen an old reminder, then cancel
the revised class. Require the latest status wherever the learner enters. A
cancelled slot should offer a recovery route. It should never show a
countdown to a room that cannot open.
L04 / A syllabus that survives a batch change + Session rules / 997 +
```
