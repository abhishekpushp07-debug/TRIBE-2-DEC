# V3 Step 12 (week 3, A USEFUL LESSON): An accessible lesson across devices

Engineering p952 + Mission p952. Verbatim.

## ENGINEERING p952
```
try. STEP 12 / WEEK 3 / A USEFUL LESSON PLAN / 14
An accessible lesson across devices
Give one active writer authority over
resume position
Begin red
Open one edition on two devices. Pause A at 42 seconds, take over on B, then
rewind B from 60 to 25 seconds. Deliver A’s delayed write last. Assert the
stored position remains 25 seconds. Retry B’s accepted write after losing its
response. Preloading another lesson must never take ownership.
Contract
POST /v1/progress/sessions returns an opaque writer token after a deliberate
start. PUT /v1/progress/{workId} requires an Idempotency-Key plus
writerToken, editionRevision, sequence, expectedProgressRevision,
positionMs and intent. Check current access, writer epoch, history generation
and measured duration against progress_checkpoint. Reject stale updates
with 409.
Accessible playback
Use GET /v1/works/{id}/accessible-assets to load authorized tracks. Exercise
keyboard focus on Next.js and labelled controls in React Native. Simulate a
quality downgrade and subtitle failure without resetting playback.
Proof
Capture screen-reader output, network bytes and ordered checkpoint
revisions. Disable synchronized writes on rollback, preserve confirmed
progress and label any temporary device-only position. Check that ending a
session clears all account-specific resume information from memory.
S22 / Accessible interfaces and languages + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 12 / WEEK 3 / A USEFUL LESSON PLAN / 14
An accessible lesson across devices
Resume the last deliberate pause
A two-device lesson
Ananya pauses a portrait demonstration at forty-two seconds on her phone.
At a library computer she opens the same lesson with the sound off. Offer
“Resume at 0:42” beside “Start again.” Show which captions and transcript are
available before she starts.
Controls she can reach
Let her pause, seek, change quality and choose captions with a keyboard or
screen reader. Keep controls reachable in landscape and portrait. A low-data
setting should reduce transfers without hiding legible text or silently starting
the next video.
Conflicting state
The phone reconnects with an old checkpoint after Ananya reaches a minute
on the computer. Keep the newer viewing session in control. If saving fails,
explain that the present position is on this device only.
Founder demonstration
Use real web and native controls. Interrupt the connection, resume at lower
quality, seek backwards on purpose and reopen the lesson. The deliberate
rewind must survive an older delayed update.
S22 / Accessible interfaces and languages + Session rules / 997 +
```
