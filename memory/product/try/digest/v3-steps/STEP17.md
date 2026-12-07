# V3 Step 17 (week 4, DELIVER THE LEARNING PROMISE): The missed teaching turn

Engineering p957 + Mission p957. Verbatim.

## ENGINEERING p957
```
try. STEP 17 / WEEK 4 / DELIVER THE LEARNING PROMISE PLAN / 14
The missed teaching turn
Reconcile the teaching queue under
reconnect
Scope for approval
Extend ticket 16 with a persisted feedback turn, moderator removal and visit
recovery. Keep teacher authority separate from participant capture choices.
POST /v1/teaching-turns/{id}/transitions checks actor, expected revision and
intent. Accepting grants permission to speak. The learner still explicitly
unmutes.
Surface area
Store teaching_turn, turn_transition and moderation_action against the
occurrence and enrolment. POST /v1/occurrences/{id}/moderation-actions
records a scoped restriction. POST /v1/visits/{id}/resume checks the room
generation, current role and unanswered obligations. Render the committed
revision for both roles.
First failing test
Disconnect a learner during an offered turn, advance the next speaker and
replay a stale completion. Assert the missed turn remains owed. Race
moderator removal with credential renewal. Require an effective provider
revocation and a denied unauthorized resume.
Review and rollback
Show the turn timeline, observed source permissions and final queue on both
clients. Prove repeated completion produces one effective acknowledgement.
If state reconciliation fails, stop automated promotions and restore a manual
teacher queue with all outstanding obligations retained.
L31 / Weak connections and rejoining + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 17 / WEEK 4 / DELIVER THE LEARNING PROMISE PLAN / 14
The missed teaching turn
A learner can be absent and still owed a
turn
The classroom view
Farah has six learners and promises each a short personal critique. Dev’s
connection fails just as his turn begins. The teacher needs to continue the
class without marking his feedback delivered. Show distinct states for waiting,
invited, in progress, interrupted and fulfilled.
A second responsibility
A moderator removes a participant who is disrupting the room. That person
must not reappear on microphone through a reconnect. Keep a private
record for any service remedy. Do not reveal the restriction or its reason to
the rest of the group.
Founder demonstration
Bring Dev back after the next speaker has started. He should see a protected
place to resume or a stated alternative. Ask the teacher to acknowledge actual
delivery once. Replay the earlier interruption notice and confirm that it cannot
erase the completed critique or create a second claim.
L31 / Weak connections and rejoining + Session rules / 997 +
```
