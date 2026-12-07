# V3 Step 13 (week 3, A USEFUL LESSON): The instructor’s first course

Engineering p953 + Mission p953. Verbatim.

## ENGINEERING p953
```
try. STEP 13 / WEEK 3 / A USEFUL LESSON PLAN / 14
The instructor’s first course
Bind course publication to one exact
lesson
Scope for approval
Implement a free course page and publication action for one named
instructor. Keep checkout, scheduling and practice submission outside this
change. Reference the immutable edition from ticket 07 and the accessible
player from ticket 12.
Surface area
Use the Next.js course page, React Native course detail and NestJS publication
handler. POST /v1/classes/{id}/publications accepts draftVersion, mode and
an approved free offer reference. The classes and courses routes share one
course ID. Persist course_revision, curriculum_step and a publication pointer.
Pin instructor authority, the required lesson, expected exercise and permitted
preview.
First failing test
Remove the only approved lesson immediately after owner preview. Assert
the command refuses the stale draft and a guest receives neither the
unreleased title nor a media link. Race two identical publication retries.
Require one visible revision and one durable receipt.
Review and rollback
Return the two client captures, role-scoped query results, failing and passing
command output and release receipt. Restore the preceding qualified pointer
under current policy if publication is disabled. Preserve the private draft and
independent player behavior.
L20 / Curriculum and mobile micro-lessons + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 13 / WEEK 3 / A USEFUL LESSON PLAN / 14
The instructor’s first course
A sales page should make sense before
there is a price
What a learner needs
Asha opens a course called “Make dialogue clear on a phone.” She wants to
know what she will be able to do, how long she needs and whether special
equipment is required. Show the actual instructor, a reviewed thirty-second
introduction, one required portrait lesson and a sample of the expected
before-and-after result.
The bounded promise
The first lesson teaches a change in microphone distance. The five-minute
practice asks for two short takes. This version offers a free lesson and a clear
next step. Avoid displaying a paid certificate, a guaranteed job or a private
mentoring promise that the instructor has never approved.
Founder demonstration
Make the instructor withdraw the required example between preview and
publication. The guest must see no broken offer. Show the owner exactly
which dependency needs repair. Restore the authorized example, publish
once and check the lesson with captions on a narrow screen.
L20 / Curriculum and mobile micro-lessons + Session rules / 997 +
```
