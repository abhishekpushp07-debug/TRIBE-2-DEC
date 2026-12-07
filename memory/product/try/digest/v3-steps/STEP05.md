# V3 Step 05 (week 1, ACCESS BOUNDARIES): A creator page with limited help

Engineering p945 + Mission p945. Verbatim.

## ENGINEERING p945
```
try. STEP 05 / WEEK 1 / ACCESS BOUNDARIES PLAN / 13
A creator page with limited help
Resolve one scoped studio assignment at a
time
Bound the change
Keep PUT /v1/me/professional for workspace preference and GET
/v1/profiles/{handle} for approved fields. Add GET /v1/studios/{id}/desk and
POST /v1/studio-invitations/{id}/accept. Use separate contracts for the public
page and authenticated workspace. No seller activation belongs in these
operations.
Break it first
Forward an invitation to the wrong principal. Race valid acceptance with
cancellation and submit a caption correction after revocation. Assert no title
leakage, at most one assignment and no write following a committed
revocation. Verify the owner cannot start a sale through workspace
preference.
Model
Link studio_owner, studio_invitation and studio_assignment by immutable
identifiers. Store the token digest, intended subject, allowed action, resource
revision and exclusive end. Lock the invitation before consumption. Validate
the issuer’s current authority and bind one assignment to each accepted
invitation. Apply row policies and narrow column grants.
Review
Show owner, delegate and guest payloads, including a denied earnings
request. Disable issuance on rollback and preserve the ability to revoke
existing grants. Show that a replacement take cannot silently inherit the old
invitation.
S16 / Creator mode and seller status + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 05 / WEEK 1 / ACCESS BOUNDARIES PLAN / 13
A creator page with limited help
The tutor gets help without sharing her
password
One visible identity
Riya teaches sound editing and plans to release a short mystery later. Her
public page should show one approved name and a sample class outline.
Draft video titles, seller review, contact details and inactive products stay
inside her workspace.
A very small invitation
Use a seeded text track without a player. Invite a colleague to check its Hindi
captions until Friday evening. Show the track, allowed action and end time.
The colleague sees the assigned track, a way to return corrections and the
time remaining.
Two independent restrictions
Riya can prepare her page before she is cleared to sell. Her colleague cannot
set prices, view earnings or open other learner submissions. Replacing the
assigned take requires a fresh permission check.
Founder test
Show both screens side by side. Forward the invitation to a third account,
then withdraw it while the colleague is editing. Require a visible explanation
and verify that no late correction changed the released version.
S16 / Creator mode and seller status + Session rules / 997 +
```
