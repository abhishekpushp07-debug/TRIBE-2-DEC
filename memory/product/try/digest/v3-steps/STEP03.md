# V3 Step 03 (week 1, ACCESS BOUNDARIES): A clean handover on one phone

Engineering p943 + Mission p943. Verbatim.

## ENGINEERING p943
```
try. STEP 03 / WEEK 1 / ACCESS BOUNDARIES PLAN / 13
A clean handover on one phone
Fence every callback with an account and
session epoch
Surfaces
Use DELETE /v1/me/sessions/{id} with an ownership check. Add a revocation
epoch to session_family and bind installation_session rows to the
authenticated principal. Protect both with row policies. Touch the native
account switcher, web session provider, upload queue and private cache
adapters.
Fail on a late write
Pause a progress response and a mock upload completion for account A. Sign
out offline, sign in as B, then release both callbacks. Fail if B renders A’s
sentinel, persists its draft, resumes its transfer or receives its notice. Replay
A’s revoked token against the API.
Handover
Advance the local epoch before clearing local keys, caches, deferred
mutations and navigation. Compare captured owner and epoch before every
callback writes. Revoke the server family when reachable. Report local
revocation separately from unfinished downstream cleanup. Ensure a
pending revocation can target only the original family.
Proof and fallback
Record a device restart, redacted storage inventory and rejected network
attempts. Disable rapid switching on regression and require full sign-out with
the same cleanup guarantees.
V15 / Resumable media uploads + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 03 / WEEK 1 / ACCESS BOUNDARIES PLAN / 13
A clean handover on one phone
The second student starts with an empty
desk
The interruption
Ritu has an unsynced lesson answer, a partly uploaded video and an open
earnings screen. Her flatmate needs the phone to view a free lesson. Ritu taps
“Switch account” while the connection is unstable.
One decision first
If work exists only on this phone, show a count and the last confirmed save
time. Offer “Stay and sync” or “Discard local changes and leave.” Explain which
confirmed work can be recovered later. Never silently promise that a pending
upload will finish.
During handover
Hide private screens immediately after sign-out is chosen. Clear local
previews, notifications under app control and pending tasks. A failed remote
sign-out needs a separate status without reopening the old workspace.
Demonstrate the risk
Open the second account, restore the connection, press Back and restart the
app. Deliver a delayed success from Ritu’s original upload. The second student
must see neither her answer nor a success message about her video.
V15 / Resumable media uploads + Session rules / 997 +
```
