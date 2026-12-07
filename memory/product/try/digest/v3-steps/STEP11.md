# V3 Step 11 (week 3, A USEFUL LESSON): Playback with a short permission window

Engineering p951 + Mission p951. Verbatim.

## ENGINEERING p951
```
try. STEP 11 / WEEK 3 / A USEFUL LESSON PLAN / 14
Playback with a short permission window
Bind edge delivery to a current playback
session
First test
Start playback and retain a child playlist, initialization fragment, encrypted
segment, key path and subtitle reference. Expire the grant between requests.
Replay each reference under another subject, attempt direct origin access
and repeat during an authorization outage. No protected bytes should arrive
on rejected requests.
Contract
POST /v1/playback/sessions accepts an edition. Use the same decision service
as POST /v1/access-leases for the stream action. Resolve audience, current
grant sources, restrictions, region, released edition and active package.
Return a short session reference, manifest reference, permitted text tracks
and expiry. Never log bearer values.
Delivery
Bind playback_session to subject or bounded guest session, package, action,
generation and deadline. Enforce the checks on every protected edge
resource, including cached responses. Cap lifetime at the earliest applicable
rights deadline. Revalidate on renewal and fail closed when policy cannot be
verified.
Proof
Collect redacted request outcomes and measured revocation delay, including
buffered playback. Disable new grants on rollback while retaining withdrawal
and invalidation paths.
T15 / Access grants and locked media + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 11 / WEEK 3 / A USEFUL LESSON PLAN / 14
Playback with a short permission window
The video stops and the student knows
why
A narrow promise
Sana starts the approved free lesson while waiting for a train. The teacher
then discovers a problem and withdraws it. In a separate test, a timed viewing
permission expires during the same scene. Each interruption has a different
remedy.
Student choices
For the withdrawn lesson, say “This lesson is unavailable” and offer a return to
the library. For an expired permission, offer “Check access” and the valid
purchase history where applicable. If verification is temporarily unavailable,
explain that TRY could not check access and invite a retry.
A realistic limit
A player may have already received the next few seconds. Explain the
maximum permission window and how much video the pilot buffers.
Distinguish stopping new delivery from erasing something already shown.
Founder demonstration
Expire access mid-scene on a test account. Try the same stream on another
phone and inspect captions and lower-quality versions. Every protected
request should obey the same boundary.
T15 / Access grants and locked media + Session rules / 997 +
```
