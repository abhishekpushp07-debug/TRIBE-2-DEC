# V3 Step 10 (week 2, CATALOGUE AND RELEASES): One approved free release

Engineering p950 + Mission p950. Verbatim.

## ENGINEERING p950
```
try. STEP 10 / WEEK 2 / CATALOGUE AND RELEASES PLAN / 14
One approved free release
Serialize release and withdrawal against
the same work
Make the race fail
Seed approved cut r12, a separately cleared sample and a private master
bearing a sentinel. Withdraw approval after scheduling. Race the release
worker with a hide command. Fail if any stale generation reopens the work,
leaks the sentinel or substitutes an unreviewed track.
Contracts
POST /v1/works/{id}/releases binds revision, releaseAt, displayZone and an
idempotency key. Return the intent and readiness. POST /v1/works/{id}/hide
binds the reason to an operation key. Use GET /v1/samples/{id} for the
permitted sample projection.
Apply one decision
Store release_intent, sample_revision and access_generation. On dispatch
lock the work and re-read current editorial approval, consent, captions,
package and audience. Publish only the selected projection. Hiding
increments the generation and commits a cleanup request before returning.
Reject outdated workers.
Evidence and rollback
Show release history, anonymous responses, public page metadata and
delayed cleanup status. Disable publication without blocking withdrawal.
Preserve approved media privately for review and verify no automatic
republish occurs. Include a stale browser tab and a search cache in the
withdrawal test.
V06 / What a preview can accidentally reveal + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 10 / WEEK 2 / CATALOGUE AND RELEASES PLAN / 14
One approved free release
Show exactly which cut is going public
The release desk
A tutor has a long camera take, a one-minute approved lesson and a
ten-second sample. Part of the raw recording includes a student’s name on a
notebook. The tutor needs confidence about what someone opening a public
link will see.
Before release
Show the exact cover, title, cut duration, sample duration, caption language
and planned release time in the chosen zone. Provide separate review
controls for the lesson and its sample. Block release if captions belong to a
previous edit or if either cut lacks approval.
While waiting
Use “Scheduled” until the release checks finish. If approval changes before the
deadline, show the owner “Release paused” and name the item to review. An
unapproved sample cannot fall back to the opening seconds of the master.
Founder check
Inspect the public page, then withdraw the work at the scheduled instant.
Refresh the page and query its sample. Show a neutral unavailable state on
both paths.
V06 / What a preview can accidentally reveal + Session rules / 997 +
```
