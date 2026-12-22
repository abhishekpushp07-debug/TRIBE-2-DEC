# P006-1 · Native Android shell

D-180 supersedes the old Expo titles. Use Kotlin, Compose and a profile test module.
D-218 keeps one dark theme. Start on an empty public Home without private data,
credentials or a network dependency. Keep the store identity open for OA-04.

- R1 (1A, 1B). Build a local app on the pinned toolchain (D-158, D-161, D-162).
  Launch Home. Disable backups and cleartext. Register no external link until its
  host, route fixtures and eligibility service are available.
- R2 (1C, 1I). Take only allowlisted route IDs. Defer private navigation until
  the account is known. Accept a fresh decision once, for the latest request
  in that account generation. Invalidate pending work on logout or switch.
  See engineering book G pages 11 and 126–130 (S18).
- R3 (1D). Keep provisional Galaxy Glass §4 tokens in one place. Static first,
  with no frame loop. Check text contrast at the brightest panel.
- R4 (1E, 1U). Show words for loading, empty, ready, failed and access changed.
  Only ready carries data. Empty Home contains no invented user activity.
- R5 (1F, 1G). Default to the device locale. Resolve Hindi through values-hi
  and fall back to English. Support an explicit language change, readable labels,
  touch targets at least 48 dp and a scrollable layout for large type.

## 1H · Device storage

R6. On first launch, create 32 random bytes. Keep them,
the personal login and the locally bound numbers encrypted under AndroidKeyStore.
The storage API accepts personal sessions only. A shared session stays in memory.
Signing out forgets the personal token while retaining the phone binding.
Losing a binding removes only that number and its own login. A damaged record must fail closed.
See docs/design/sign-in.md sections 1, 2.8, 2.9 and 8.

## 1J and 1N · Session queries

The native shell inherits REQ-1507 through REQ-1511 and Q-1501 from
memory/product/try/P006/requirement.md. The J and N cases in
mobile/src/core/core.test.ts describe the original behaviors.

- R7. One encrypted record per landing. Bind its schema version, account,
  generation, activation and destination. A fresh process cannot recover
  cached data by repeating the same account and counter. Reload while the
  verified activation is live. Drop expired or unreadable entries.
- R8. Persist only an explicit public summary on a personal phone and only
  with an unambiguous public freshness lifetime. A shared phone, a private
  response or a no-store directive must leave no saved result. Neither the
  private response nor the login token is an input to the disk encoder.
- R9. Invalidate the account before clearing. Serialize I/O off the main
  thread. Reject stale results before storage and again before rendering.
  A switch during a write must leave no data behind for the next account.
  Exercise 200 seeded A/B timings and a write paused across a switch.

The server currently sends no-store. A cached summary never grants access.
Native device and live revalidation evidence are still required at integration.

## 1K · Local drafts and pending uploads

Use D-187, REQ-1507 to REQ-1510 and REQ-1516. This stage owns the
local whole-draft outbox. P012 owns the network PUT.

- R10. Save one authenticated, versioned file per local draft in the
  no-backup directory. Encrypt the body and pending PUT together under
  a separate AndroidKeyStore key. A shared phone remains memory-only.
  Neither filenames nor object logs disclose text or account identifiers.
- R11. A queued revision keeps the same If-Match and Idempotency-Key on
  every retry. Editing produces a different operation. An acknowledgement
  cannot clear a replacement or a different account's pending revision.
- R12. A new login or sign-out invalidates access immediately. Await old
  writes, erase the draft key and clear the folder before activating the
  next account. Recovery requires the same verified session. On unavailable
  storage, a broken key or invalid recovery, keep edits in memory only.

## 1L and 1V · Notification taps on a shared device

R13. A notification carries an opaque account reference and an allowlisted
route only. Bind the tap to the session captured at delivery. Missing, foreign,
expired or malformed messages show a neutral destination, invalidate older
navigation and never wait for the next login. A current message only starts a
fresh eligibility check. It cannot grant access. See REQ-1512 and JRN-1506.

R14. Extend JRN-1505 and Q-1501 to include draft lookup, pending uploads,
a cached summary, a delayed callback and a notification in the same switch.
Use both personal and shared second accounts. Physical device acceptance
still needs the device harness. Push delivery and provider setup come later.

## 1M · Sign-out and account changes

- R15. Revoke the old session synchronously and cancel its running calls.
  Forget the saved personal login on the IO dispatcher. Keep the phone's
  binding. Clear the draft queue and query cache even on a credential error.
- R16. Run one fresh identity check before exposing a new session. The result
  must name the requested account and still belong to the same transition.
  A failure, cancellation or newer transition must not install that account.
  No fixture identity provider is included in production.
- R17. Keep temporary reference data in the activation only. Drop it at
  revocation. This shell never persists a signed link or push token.
  P007 owns server revocation and the shared-phone lifecycle timer.

## 1P · Offline Home

R18 (REQ-1516, JRN-1504). Show an accessible, bilingual offline status
without blocking the five Home states. Remove it when the default network
is usable again. A captive portal or blocked connection is offline. Ignore
changes from an older network and stop observing when the screen stops.
Use the Android connectivity service only. No polling, Internet permission,
outbound connection or external network library. Taps cannot start an upload.

## 1P · Reconnect

R19. Attempt at most one pending revision at a time for each session.
Check the current connection and require authorization for that exact
revision. Recheck the account, operation and connection after a delayed
decision. A denial removes only the queued operation. Keep the editable
body. A lost reply or connection preserves the operation ID for retry.
An obsolete acknowledgement can never overwrite a later edit.

## 1Q and 1T · First useful frame and Android export

R20 (Q-1502). Report fully drawn only after Home can show content or an
empty state. Build a separate AndroidX profile producer and measure five
cold launches from a stopped process. On each launch require the public
empty Home in English or Hindi. A loading frame or a failed start does
not count as a usable screen. Measure on a physical phone before acceptance.

R21. Assemble the R8 release APK without signing. Record the actual package,
size and permissions. Keep the local application ID and keys out of release
signing. Do not distribute or publish this build. Debug remains the
installable local preview. No Android release size limit is inferred from
the retired Expo JavaScript budget.

## 1R · Startup with damaged local state

R22. A damaged phone record cannot make startup allocate an arbitrary
amount of memory. Bound the encrypted record at 256 KiB before allocating
or replacing it. Reject short, growing and partial records. Never treat
unreadable credentials as a fresh phone. Retain the existing retry screen.
R23. Unavailable optional language settings or network status must not
block Home. Keep an in-memory language change if writing it fails. Preserve
cancellation and let credential failures follow the protected path.
Low-memory device launch evidence is still required.

## 1O · Localized request failures

R24 (REQ-1515). Turn only a recognized status and code pair into specific
English or Hindi copy. Give transport failure its own message and use a
generic message for an invalid response or an unknown or inconsistent
pair. Never retain or display a server title, detail, identifier or raw
error text. A problem cannot supply an action or trigger a retry.
Keep the existing local Home failure and retry behavior.

## 1G · Header at large text sizes

R25 (REQ-1514). At narrow widths or larger type the language control must
yield to a new line before it squeezes the Tribe label. Keep the app name
first and use the natural text sizes, a visible gap, a 48 dp minimum target
and a single accessible button label. Both languages must still scroll.

## 1H · Local data stays on this phone

R26. Keep Android backups disabled. Explicitly exclude every app data
domain from cloud backup, Android device transfer and cross-platform iOS
transfer, including device-protected storage. Do not export preferences
or depend on another device having the same AndroidKeyStore key.

## 1F and 1B · Localized install and launcher

R27. Ship English and Hindi together in every local installation, including
installations from a split app bundle. The language switch must work offline.
Save only the selected language with an asynchronous preferences edit.
R28. Provide the same orbit silhouette for a themed Android launcher.
Retain the dark background and foreground on other launchers.

## 1G · Line height

R29. Every Home label uses at least 1.5 times the font size for line
height, including the offline message and multi-line headings. Keep
font scaling enabled and preserve the approved type sizes in both scripts.

## 1G · Home action visibility

R30. The language and retry buttons must stay distinct against the sky
and the Home panel. Give their labels a stable backing with contrast
at least 4.5:1. Keep the outline at least 3:1 against both the fill and
adjacent surfaces, including a star over the brightest part of the sky.
Keep the existing shape, touch target and spoken label.

## 1F and 1R · Language during activity recreation

R31. If saving a language change to preferences fails, retain the selected
English or Hindi on the current Home and through ordinary Android activity
state restoration. A late read of the old setting must not replace a tap or
a restored choice. Continue to use the device locale absent a valid tag.
Keep account, phone, retry and screen state out of the language record.
A new task with no saved state still uses preferences or the device locale.

## 1E · Five-state copy lint (REQ-1505, Q-1504)

R32. Fail make lint if Home or a main-source *Screen.kt lacks words
for loading, empty, ready, failed or access_changed in English or Hindi.
Home keeps its existing keys. For a new screen use the file stem without
Screen in snake case as the prefix, for example MyClubScreen.kt uses
my_club_ready. Keep preview and test screens out of the shipping count.

R33. Count missing state copy once per screen and missing Hindi once per
translatable default string. Include other UI words such as Retry. Reject
blank strings, malformed input and duplicate names. Report the resource
and language without echoing display text. Keep the brand untranslated.

## 1G · Wrapped actions

R34. At 200% text scale in a narrow window, center each line of a
wrapped action label inside its rounded outline. Keep the existing
single-line controls and their full 48 dp minimum tap areas. Check
Retry and language changes with English and Hindi at 240 and 280 dp.

## 1C · The latest tap owns the destination

R35 (R2, REQ-1506). Each new route tap replaces the previous intent, even
if its ID is rejected. A rejected tap drops a deferred destination before
or during identity verification and retires an outstanding eligibility
check. It cannot change the current account. A later valid tap still needs
its own decision. No external link registration is added.

## 1P · Unusable upload acknowledgements

R36 (R11, R19, REQ-1516). An unusable server version is a missing
acknowledgement. Keep the exact pending revision, its prior If-Match and
its operation ID. Do not throw, normalize the reply, erase an edit or mark
it sent. Only settle after a usable reply. Apply the same version rule on
creation and reconnect. Keep nonblank opaque versions free of controls and
within the writeUTF field limit, including multibyte characters.

## 1K · Encrypted draft byte budget

R37 (D-187, R10 to R12). Measure the versioned record, including account,
revision and pending operation fields, against the existing 1 MiB plaintext
limit. Accept text through the exact UTF-8 boundary. Bound the encoding
allocation before it starts. Invalid Unicode and larger replacements stay
in memory without opening a write key. Never recover the older queued edit
in their place. Preserve the existing file format and retry identity.

## 1J and 1N · Freshness at delivery

R38 (R7–R9). A personal phone may display a public summary only before
its original deadline. Check after opening the encrypted record and again
when delivery resumes. Evict an entry that expired during decoding. A new
request for the same destination also rules out a suspended result. Keep
shared phones memory-only and never extend the lifetime by reading.

- QueryAgeTest.expiryWhileOpeningTheKeyDropsTheFile
- QueryAgeTest.expiryWhileReturningToTheCallerDropsTheResult
- QueryAgeTest.lastFreshMillisecondIsUsable
- QueryAgeTest.newRequestWithDenialSuppressesSuspendedSummary

## 1P · Independent retries

R39 (REQ-1516, R11, R19). In the current activation, an unavailable
authorization or a missing, failed or unusable reply for one queued
draft must give another pending draft the next online turn. Retry
the same body, If-Match and operation only after a fresh authorization.
Keep one foreground attempt at a time. A busy or offline check does
not use a turn. Never restore a settled, replaced or signed-out revision.
This ordering is in memory. No background scheduling or transfer is added.

- UploadTurnTest.lostAndInvalidRepliesLetOtherDraftsThrough
- UploadTurnTest.authorizationTimeoutAndTransportFailureKeepTheirPlaceInRotation
- UploadTurnTest.busyAndOfflineChecksLeaveTheQueueAlone
- UploadTurnTest.lateFailureNeverRestoresAnEditedOrSignedOutDraft

## 1F · Return to the phone language

R40 (REQ-1513, JRN-1502). From Home, open Settings and choose English,
Hindi or the phone language. The selected option describes the saved
mode, even if the phone and a manual choice use the same language.
Choosing phone language clears the stored override. An old preference
cannot replace this choice while a read is finishing, when preferences
are unavailable, or on activity recreation. Keep the one-tap switch.
Its target must match the actual label, including on multilingual phones.

R41 (REQ-1514). Settings shares the dark Home layout. Expose a named
pane, a heading and a group of three radio options. Give each option
at least 48 dp of touch height and show selection without relying on
color. Back leaves the current language unchanged. Selecting a mode
returns to Home. The controls scroll at large text sizes.

- P006 Settings language mode follows device changes and keeps the shortcut
- P006 Settings uses the visible translation for the shortcut and names every choice
- P006 Settings exposes a single selected option and exits without changing Home

## 1F · Optional language storage during startup

R42 (R23, R27, R31, R40). A slow language read must not hold up local
startup or retry. Read once for the activity. Reflect a tap immediately,
including reset while an older read is pending. Queue edits off the UI
thread in tap order. A fresh activity must see completed edits, including
the difference between explicitly choosing English and following an
English phone. Keep the existing private file and the single language key.

- P006 Settings restores once without delaying startup or retry
- P006 Settings keeps ordered language edits off the UI thread

## 1G · Keyboard focus on Home and Settings

R43 (REQ-1514, JRN-1508). Show a distinct focus outline on every
keyboard-focused Home button and language row. Keep the filled radio
indicator on the selected mode even when focus moves elsewhere. Put
the outline outside the control so it cannot move or cover text.
Use at least a 2 dp stroke and 3:1 contrast against the adjacent
surface. Keep the 48 dp targets, spoken labels and native focus order.
Keyboard selection returns to a usable Home. At 200% text, a focused
control must still be reachable by scrolling.

- P006 Settings focus ring follows keyboard focus without covering labels
- P006 Settings and Home actions share a focus ring before their input targets

R44 (R43, REQ-1514). At 240 × 360 dp and 200% text, a keyboard user
can tab down to Retry, shift-tab back to Settings and open it. Keep
the focused Back control and its outline in view when the header wraps
differently. The same applies when returning and changing language.
Never scroll to an unfocused control.

- P006 Settings keeps the focused control and outline in view after a resize

R45 (REQ-1514). System Back or choosing a language can remove a focused
radio while the Settings button is out of view. Return keyboard focus
to that button. Preserve native Tab and Shift-Tab order. Never claim
keyboard focus on initial load or on a touch-only return.

- P006 Settings returns keyboard focus to the opener after a pane closes

## 1P · The latest offline status wins

R46 (R18, REQ-1516, JRN-1504). If Home is busy during a burst of
connection updates, show the last reported state once it catches up.
Neither a final loss nor a final validated connection may disappear
behind repeated events. A replacement default route stays offline
until Android validates it. Late notifications for the previous
network cannot undo recovery.

R47 (R18, R23). If Android refuses a callback, take a current snapshot
when possible. Check again on the next foreground start. Never poll,
unregister a listener that was not installed or block Home. Leave
language, focus and pending writes alone.

- P006 offline Home keeps the latest Android status during callback bursts
- P006 offline Home waits for validation after a default route changes
- P006 offline Home takes a snapshot even if callback registration fails

## 1P · Suspended or captive default route

R48 (R18, R46, REQ-1516). Keep Home offline while Android marks the
default route as captive or suspended, even if it still reports Internet
and validation. Reevaluate on every capability change. Clear the banner
only when the default route is usable and unblocked. Android 26 and 27
lack the suspension flag and must still accept an ordinary validated
route. Preserve the same rule for snapshots and callbacks.

- P006 offline Home rejects a captive route even with stale validation
- P006 offline Home requires an unsuspended route only from Android 28

## 1O · Read the generated health client's response body

R49 (REQ-1515, P002 R16–18). Limit the small readiness body to
16 KiB of uncompressed UTF-8. The caller bounds the incoming stream.
Reject oversized, incomplete or malformed bytes before using any
field. Read one JSON object. Reject a second value or a duplicate
top-level name, including escaped equivalents. Never log the body.

R50. Preserve JSON strings and booleans as distinct types. Convert
integer tokens within Int range without rounding or accepting decimal
or exponent notation as a status. Android accepts mixed-case literals.
Reject them even when they would otherwise become true. Keep unknown
members visible to the generated client, including nulls and containers.
Do not materialize nested extension trees. Leave the readiness decision,
problem fields, HTTP status, headers and media type to P002-A.I. Return
an empty field map for an invalid body, which the client rejects.
No dependency, HTTP permission, retry, endpoint or screen change.

- P006 health bodies require a bounded strict UTF-8 document
- P006 health bodies reject repeated keys and trailing values
- P006 health fields preserve primitive types and extension presence
- P006 health bodies reject Android mixed-case literal coercion

R51. A decimal point in an unquoted numeric token needs a following
ASCII digit. Apply this before skipping an extension. Accept ordinary
fractions, numeric exponents and periods in text.

- P006 health bodies check fractional syntax inside skipped values

R52. A JSON Unicode escape needs exactly four ASCII hexadecimal digits.
The Android reader may otherwise accept a sign, a non-ASCII digit or a
full-width letter in a field name. Keep valid escaped names and literal
backslashes working. Verify with the generated client in the host.

- P006 health bodies reject nonstandard digits in Unicode escapes

## 1J and 1N · Freshness during a request

R53 (R7–R9, R38). Measure the public summary lifetime from the
request ticket's monotonic start. Discard a summary if the response
has spent its full lifetime in flight, even on the first write.
Evict a prior file on that landing. Preserve a fresh live response
for the current caller. Reject a backwards clock or a deadline that
cannot be represented. The last fresh millisecond remains usable.

R54. Deduct the upstream Age in seconds. No header means zero. A
present value must be a single ASCII decimal integer with only outer
space or horizontal tab padding. Refuse an invalid, duplicated,
overflowing or exhausted age. A malformed freshness policy cannot
permit persistence. Only explicit public Ready projections remain
eligible. Changing the account invalidates the request as before.

- QueryAgeTest.requestTimeConsumesTheLifetime
- QueryAgeTest.exhaustedRequestEvictsWithoutSuppressingLiveContent
- QueryAgeTest.aReversedClockCannotRefreshTheRecord
- QueryAgeTest.anUnrepresentableDeadlineLeavesNoRecord
- QueryAgeTest.upstreamAndRequestAgeBothCount
- QueryAgeTest.invalidAgeOrPolicyClearsThePreviousFile
- QueryAgeTest.ageCannotOverridePrivacyOrAnAccountChange
- QueryAgeTest.malformedWhitespaceCannotAuthorizeStorage
