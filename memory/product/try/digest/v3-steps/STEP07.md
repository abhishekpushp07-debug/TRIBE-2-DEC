# V3 Step 07 (week 2, CATALOGUE AND RELEASES): One catalogue and three sequences

Engineering p947 + Mission p947. Verbatim.

## ENGINEERING p947
```
try. STEP 07 / WEEK 2 / CATALOGUE AND RELEASES PLAN / 13
One catalogue and three sequences
Pin each placement to an immutable
edition
Data shape
Add work, work_edition, collection, collection_revision and placement. Each
placement names a stable slot, position, edition and function within its
revision. Enforce unique positions and slots per revision. Validate studio
ownership and permitted reuse separately. Seed one private course, one
reference season and one private club collection.
Fail first
Two editors reorder the same revision under one ETag. Expect one success
and one 412. Try a duplicated slot, a missing promised episode and a bonus
made compulsory. Each invalid order must leave the prior sequence and all
three visibility settings intact.
Contract
Create private work through POST /v1/drafts. Preserve PUT
/v1/seasons/{id}/order for an exact permutation. Use PUT
/v1/courses/{id}/curriculum with a seeded batch reference until scheduling
arrives in step 14. Lock the current revision, validate If-Match and append new
placements before switching the chosen pointer.
Proof
Compare ordered identifiers before and after each write. Revert the current
pointer under version control while retaining previously assigned revisions.
Confirm public discovery returns no seeded object.
V13 / Creation menu and drafts + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 07 / WEEK 2 / CATALOGUE AND RELEASES PLAN / 13
One catalogue and three sequences
Move a lesson without changing
somebody’s episode
One recording, three decisions
An editor uses a bus-stop scene in three private examples. A class puts it after
the microphone demonstration. The 8:17 uses it as part of its second episode.
A club collection offers a separate version with the editor’s spoken
commentary. Each version needs its own description and release decision.
Reorder one product
In the class editor, move the exercise above the demonstration. Preview the
old and proposed orders before saving. Existing learners assigned the earlier
edition should still see their promised sequence. A change to the course
cannot reorder the drama or publish the commentary.
A second editor arrives
On a stale device, another editor moves the same lesson. Show “The outline
changed. Review the new order.” Retain the attempted move locally until the
editor chooses what to keep.
Founder check
Inspect all three private examples, the earlier class outline and a signed-out
view. Require zero public listings, including search suggestions.
V13 / Creation menu and drafts + Session rules / 997 +
```
