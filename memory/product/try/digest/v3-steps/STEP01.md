# V3 Step 01 (week 1, ACCESS BOUNDARIES): A link worth opening

Engineering p941 + Mission p941. Verbatim.

## ENGINEERING p941
```
try. STEP 01 / WEEK 1 / ACCESS BOUNDARIES PLAN / 13
A link worth opening
Return the smallest authorized public
representation
First boundary
Add GET /v1/public/links/{token} to the NestJS contract and a matching Next.js
route. Use a migration for public_link and public_preview_revision, with a
unique token digest and indexed foreign keys. Enable and force row policies
immediately. The restricted guest principal can read only the current
approved projection.
Red test
Seed a private master with a sentinel in its title, a separate reviewed cover
and a withdrawn revision. Fail if the master, its storage path or the withdrawn
text appears in HTML, metadata, prefetches or JSON. Test a forged rendition
override.
Return shape
Expose kind, targetId, publicRevision, previewMode, title, public coverRef,
byline, durationSeconds and approved summary. Use the proposed contract
on page 17. Collapse missing and withdrawn states to one 404. Return 503 on
unavailable policy. Avoid persistent page caching for the pilot.
Evidence
Capture the response bodies, first-load network trace and guest SQL visibility
before and after withdrawal. Show a lightweight text fallback with the image
blocked. Revert the route before reversing its migration on a disposable
database.
Proposed OpenAPI / 017 + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 01 / WEEK 1 / ACCESS BOUNDARIES PLAN / 13
A link worth opening
A student can judge the link before signing
up
The first few seconds
Meera receives a link called “Fix your dialogue recording” between lectures.
She has one bar of reception and no TRY account. Open a small page showing
a reviewed cover, a plain-language outcome, the teacher’s public name and
the lesson duration. Put the text first on slow connections.
One honest limit
This first build has no player. Show “Lesson preview” and a readable outline.
Remove the play triangle, purchase button and sign-in prompt. The student
can understand the exercise even when the cover fails to load.
After withdrawal
A teacher notices an unapproved face in the image and withdraws the
sample. Reopening the link should show “This preview is unavailable.” A
temporary service interruption should invite a retry without suggesting a
permanent removal.
Founder check
Open the same link in a new browser, in a message preview and after
withdrawal. Ask which copies TRY can remove directly and which another
service may retain.
S17 / The public profile boundary + Session rules / 997 +
```
