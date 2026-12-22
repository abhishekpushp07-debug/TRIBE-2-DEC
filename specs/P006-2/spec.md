# P006-2 · Comparing Galaxy Glass directions

The owner should be able to compare the same five offline screens in ten
directions, in either language, without changing the public Home screen.
These are acceptance checks for the first part of the unit. Their names
describe the evidence to collect. No renderer or device run is claimed here.

## 2A · Read the references

**R1 — Reference coverage.** Account for images 01–07, written references
8–9 and V1–V11 in the brief. Keep the staff and creator dashboards distinct
(C-059). Preserve all 16 Sky colours with C-054's two corrections. The only
theme is dark (D-218). Check **Trace each design choice to its reference** by
comparing the brief and palette to the sources, including the excluded controls.

## 2B · Research

**R2 — Sources for decisions.** Check **Separate published findings from
hypotheses**. For Apple Liquid Glass, Material 3 Expressive, native Android
blur cost and cropping, Skia shaders and Instagram and YouTube feed and tap
latency, record the primary source, read date, supported claim and consequence
for Compose. Mark missing evidence and rival implementation details unknown.
Only measured runs can support a performance comparison.

## 2C · Shell baseline

**R3 — Reproducible baseline.** Check **Review Home before the new material**
on the P006-1 shell. Record the source revision, renderer or device, locale,
dimensions, state and font scale. Include beauty, hierarchy, contrast, motion
and observed frame rate. Keep unsupported scores blank. Follow the native
audit in the design-review guide with the D-218 dark-only amendment.
Record source facts separately from pixels, gestures and timing.

## 2D · Ten recipes

**R4 — Independent variations.** Check **Ten directions keep one set of
controls**. Every row has a unique identifier, palette, sky geometry, glass
recipe, type pairing and motion target. Keep screen content and actions
identical across directions. A text label alone cannot distinguish two skies.

## 2E · Real screens with local data

**R5 — Isolation.** Check **Only debug can open the comparison**. All demo
routes, data and translations live in the debug source set. A release build
has no entry point or demo strings. Normal launch still opens P006-1 Home.
No network requests, account lookup, purchase, entitlement or device prompt.

**R6 — Same task in every direction.** Check **Each direction reaches the
same five screens**. Compare FEED, PLAYER, CLASS, CLUB and PAYWALL (C-056).
Preserve the selected screen and fixture when switching direction. A demo
action is reversible locally. Leaving the demo forgets its state. The
paywall always shows the amount on a solid surface with a way to back out.

**R7 — Language and size.** Check **Both languages fit each phone**.
Use Android resources for English and Hindi. Base captures use 320 × 640
and 412 × 915 dp portrait viewports at normal text scale. These dimensions
are comparison defaults. Exercise large text separately through 200%.
Labels wrap, Devanagari stays joined, targets are at least 48 dp and all
actions remain reachable by scrolling. Every control has a single spoken
name and its actual role. Reject clipped labels and fallback English copy
where the screen needs a Hindi translation.

**R8 — Visual evidence.** Check **Every capture names one unique case**.
Require 10 directions × 5 screens × 2 locales × 2 sizes = 200 distinct
base cases in the dark theme. Keep screenshots from a Compose renderer in
the screen's own test folder. Link them from the report and PREVIEW.md
when available. Reject duplicate case IDs or a missing case. Separate
the static comparison from later Full, Lite and Static tier evidence.

**R9 — Legibility and motion.** Check **Glass preserves reading and control**.
Test body text at 4.5:1 and large text at 3:1 against the worst composited
background. Keep at most two accents and two live blur layers per screen,
including an active lens. No live full-screen blur. Player controls use no
blur over video and never sample its pixels (C-057). Use a still sky and
a plain control with tint, rim and shadow for reduced motion. Confirm the
fallback still shows the control, its label and selection.

## Deferred evidence

The candidate sheets define targets. In 2F record readability, budget-phone
frame rate, tap response, English and Hindi, the dark theme and beauty in
`design/scorecard.md`. Include size, Hindi typography and distinctness from
the guide. C-055 gives the owner 48 hours to override a documented choice.
Keep working during that window.
Physical hardware still has to demonstrate 60 fps on the budget phone and
feedback under 100 ms. Use the lower quality tier whenever that evidence is
missing. Track the design layer's 350 KB limit separately from the entire APK.
No shipping theme, supplier integration, data model or login change is in scope.

## 2E · Static sky and type

R10. The debug comparison starts with one cached sky per selected direction
and size. Drawing uses a fixed seed. A change of direction refreshes the
composition. Each candidate has its own shape, even with all motion disabled.
The normal app has no dependency on the comparison.

R11. Each direction uses the named action and glass opacities from 2D.
Display, body and label line heights are at least 1.5 times the font size.
Test the darkest ink on the bright action and light ink on a dark scrim
under the most transparent and most opaque tints. For the scrim test,
bound the brightest possible image by placing white underneath.

- R10, R11 — P006 debug directions match the ten written recipes
- R10 — P006 static skies cache every direction without frame scheduling
- R11 — DirectionTest.readableAcrossAllDirections
- R11 — DirectionTest.textSupportsBothScripts

## 2E · CLASS

R12. A local lesson starts with two of five exercises complete. The round
play action opens the next practice instruction. Completion advances once.
After the last exercise offer a reset. A reader can close a lesson without
credit, undo completion and start over. Changing the direction cannot reset
progress. Leaving this scene destroys its state. No audio, account or
persistent course changes occur.

R13. All words and spoken instructions come from English and Hindi debug
resources. A segmented bar and a count express the same progress. Keep
the cover decorative, the title readable, each action labelled and at
least 48 dp high. All content can scroll. Test the exercise transitions,
the two resource sets and the absence of any release call into the demo.

R14. The design control has a minimum 48 dp interactive height independent
of the font metrics. Center its text vertically and provide one localized
spoken name. Changing the selection must not restart the exercise.

## 2E · Local comparison APK

R15. The comparison requires the exact Gradle option `-PtribeCompare=true`
on a debug build. Give it a separate application ID and one launcher.
Leave the normal debug and release launchers unchanged. Remove the network
state permission from this offline fixture. No URL, external data, account
initialization, saved preference or navigation argument.

R16. Open the design selector to see all ten names. Let the owner switch
between English and Hindi. A selection preserves the current exercise
and closes the dialog. The system back action dismisses the dialog before
leaving the activity. All choices have a minimum 48 dp target.

## 2E · CLUB

R17. The debug club shows a creator tier with two planets on the cover,
a solid price strip for ₹99 per month and a prominent no-charge message.
A local Join moves to Joining, then Joined. A second tap must not start
a second operation. The owner can leave the fixture and join again. No
action touches a real billing account, entitlement, provider or network.

R18. The menu links the music lesson and club. It uses the selected language
and remembers the chosen direction on either screen. Changing language or
direction preserves the current join state. Leaving the club resets that
state. Back from the club returns to the lesson. Dismiss a visible picker
first. All visible labels and spoken controls use localized resources.

R19. The club supports the ten cached skies, normal and enlarged text,
at least 48 dp touch targets, static cover art and a vertically scrollable
layout. Capture both locales at 320 × 640 and 412 × 915 dp. Treat the
dialog as a separate capture. Real phone interaction checks remain open.

## 2E · PLAYER, FEED and PAYWALL

R20. The paused local episode "After the rain" starts at 13 of 42 seconds.
Keep the frame edge to edge with no blur, sample or decoder. Scrub by touch,
keyboard or Android progress semantics. Clamp to whole seconds in 0–42.
Announce the position. Use a separate dismissible sheet for playback speed.
Selecting a speed updates the visible setting without starting playback.
Keep the demo label and pause state visible. Show the same episode in the feed.

R21. The first feed shows a music lesson, the episode and Orbit Club.
For you starts selected. Latest changes the order. A local like changes
128 to 129 and back without leaking into another item. Each entry opens
its scene. Restore the tab and like after returning from a detail screen.

R22. The paywall presents an episode with a solid one-time ₹19 summary and
a clear no-charge message. Confirm with a full slide on a separate ticked
rail or an equivalent accessible button. A short drag, interruption or
cancellation cannot confirm. Not now goes back. Show an explicit local
result with a way to reset. No billing, unlock or provider calls.

R23. Expose all five scenes through the bilingual design menu. A selection
keeps the chosen language and design. Dismiss a visible dialog or speed
sheet before leaving a scene. Route Back to the previous scene without
growing an unbounded history. Keep demo state in memory only. Preserve the
initial class and the 48 dp minimum design target for every screen.

## 2J · Device quality at startup

R24. Initialize the process once. Use Android's low RAM classification, SDK
and primary display refresh rate. Missing information, an unreadable display,
low RAM, Android before 12 or a rate below the nominal 60 Hz class means
Static. Android 12 can use Lite. Full with lens support requires Android 13.
Use the nearest whole refresh rate to include 59.94 Hz panels. Treat
nonfinite readings as missing. Do not store or report device identifiers.

R25. Require explicit budget-phone 60 fps evidence for each enabled quality
level (C-052). Full evidence alone cannot authorize Lite on a weaker phone.
Without measurements use Static immediately, without querying Android
services. Allow a one-way fallback for the session on a failed frame budget.
A late failure for an old level leaves the current quality alone. Reduced
motion or a hidden screen suspends live effects without an upgrade on return.

R26. No new permission, listener, storage, dependency or network request.
Do not activate live rendering before a phone result. The debug comparison
stays static and release Home keeps its current appearance.

## 2F · Scorecard

R27. Use the ten directions and the same five screens from R6. Mark the
evidence level of every column. Include both languages, the dark theme,
beauty, distinctness, worst-case text contrast, Hindi typography, size cost,
frame rate and tap response. A static lead cannot win the release decision.
Keep the owner override window for the documented final selection.

## 2E · Pending lessons

R28. Distinguish the five segments by shape as well as color. Use a
solid completed step and an outlined empty step. Both must reach at least
3 to 1 against the brightest possible panel in all ten directions. Keep
the existing spoken count and the same five positions, spacing and height.

## 2U · Current screen in the picker

R29. The screen picker shows which of the five screens is open even without
colour. Give just the current row a 2 dp outline. It must reach 3 to 1
against both the tinted row and its surrounding sheet in all ten directions.
Keep the full 48 dp minimum target, localized name and single selected radio
role. Keep the design list and the scenes unchanged.

- P006 screen picker outlines only the active radio row
- DirectionTest.screenOutlineContrastsWithRowAndSheet

## 2W · Interactive design guide

R30. In the comparison launcher only, let a reviewer open a design guide
from the design menu. Use the chosen direction, the current language and
the same sky, glass, text and controls as the real comparison. The guide
is separate from the five scenes. Back returns to the menu with the
underlying scene and its in-memory progress intact.

R31. Show named colours and their actual values, a type specimen with
the current display and body sizes and a working timeline with Reset.
Scrubbing changes only the guide sample. Reopening starts with the same
13 seconds as the player demo. Keep the return action above the scrolling
content. Localize all copy in English and Hindi. No network, disk or
session state. No release entry. At 200% keep each text size, its role
and its unit on the same line in both languages.

## 2X · Rules for later screens

R32. Give later feature teams a single short reference for placing glass,
choosing accents, motion and fallback budgets, accessibility and checks
that block a design. Record what is still provisional. Link the rules to
the original guidance and to offline examples with different surfaces.

## 2M · Paused mini player

R33. From Player, minimize the paused episode to Feed at its exact time and
speed. Keep the tab and like. Opening the card or the episode restores the
same position. Repeating the cycle replaces the one card. Dismiss drops the
snapshot. Back from a restored player returns to Feed without the card.
Back from the minimized Feed returns to the lesson. A fresh episode starts
at 13 seconds and normal speed. No playback, timer, storage or network.

R34. Keep the compact card below the scrolling Feed. Show an action, paused
time and speed, and a separate labelled close button. Both actions have
at least 48 dp targets. Let Minimize wrap below the design name on narrow
screens. Use English and Hindi resources at normal and 200% text. Keep
Feed unchanged before minimizing. Leave the release shell untouched.

- R33 — SceneHistoryTest.minimizeReturnsOneSnapshotAndBackForgetsIt
- R33 — SceneHistoryTest.dismissDiscardsTheSnapshotAfterBrowsing
- R33 — P006 minimizes the current paused episode into one Feed card
- R34 — P006 mini player exposes separate bilingual open and dismiss controls

## 2N · Haptics for intentional actions

R35. Use the Android view feedback API in the offline comparison only.
A selection tick is available from our minimum API 26. From API 30 use
Confirm for a completed lesson step and Reject for a released incomplete
price slide. Older devices keep the visual result without a substitute
confirmation. Never request direct vibration or override user settings.

R36. Send one selection tick for a changed feed tab, like or player speed.
Repeating a selection, opening or leaving a scene, a seek, a redraw, Undo
or Reset stays quiet. A rail tap, missed grab or cancelled drag is quiet.
The price demo never signals a successful purchase. Preserve all controls
and behavior regardless of whether a phone plays a signal.

- R35 — FeedbackTest.selectionIsAvailableOnEverySupportedSdk
- R35 — FeedbackTest.confirmAndRejectStartAtAndroidEleven
- R35 — P006 feedback delegates to Android with no vibration permission or override
- R36 — P006 feedback follows state changes and intentional release only

## 2U · Accessible screen titles

R37. Expose one accessibility pane title for the current comparison
screen. Match the screen picker in the active language. Update it when
the screen changes through navigation, Back, minimizing or reopening the
player, and when switching languages. Changing the design or an exercise
keeps the same title. Keep individual controls separate and let Android
handle announcements. Leave the visible layout and release Home unchanged.

- P006 gives the active scene one localized accessibility pane title

## 2U · Dialog language

R38. A language change applies to dialogs as well as screen content.
Launch in English, select Hindi, then reopen the picker and check the
screen list, design guide and speed choices. Repeat starting in Hindi.
Use the language shown on the active screen for every label and action,
including the option for switching back. Preserve the current scene,
design, progress and Android system language.

- P006 comparison dialogs inherit the language selected in the app

## 2P · Contrast on static glass

R39. Check all ten directions from their actual Kotlin colours. Bound
each sky by opaque black and white. Composite the dark scrim before
adding the card tint. Check labels, body, display and actions on the
surfaces that carry them, including the active picker row and dark text
on a bright button. Body text needs 4.5 to 1. Large titles and meaningful
control outlines need 3 to 1. Keep the existing stricter title check on
the bright card. A failure names the direction, role, surface and limit.

R40. Count foreground opacity when checking a pair. Reverse the light and
dark roles without changing the result for opaque colours. Distinguish
a large title from a regular label at the same contrast. A faded caption
and an unreadable Club label must fail the check.

- R39 — ContrastTest.glassRolesAcrossAllDirections
- R40 — DirectionTest.fadingInkCanFailEvenWhenTheSolidInkPasses
- R40 — DirectionTest.darkInkOnWhiteIsAsLegibleAsWhiteOnBlack
- R40 — ContrastTest.largeTitleAndBodyHaveDifferentFloors
- R40 — ContrastTest.reportsTheFailingClubLabel

## 2O · Preview Home states on glass

R41. The design guide includes a Home example below its timeline. A
labelled button cycles through loading, empty, ready, access changed and
failure, then returns to loading. Retry in the failure example restores
ready content. Opening a fresh guide starts at loading. The example
affects no other screen. It must not require a network or a timer.

R42. Render the shell ScreenState exhaustively. The loading skeleton
uses a static highlight on the current Static tier. Empty uses its own
guidance. Only ready exposes its content. On loss of access remove the
previous content and all retry actions immediately. Use only the failed
state's localized message and optional callback. Announce changes politely.
Show the current position and action in English or Hindi. Keep the pinned
Back action, vertical scrolling, 48 dp targets and 200% text support.

- P006 the Home preview advances independently and retries locally
- P006 the glass panel replaces content across all five shell states
- P006 state preview copy includes the current step in both languages

## 2P · Root integration

R43. Run the contrast checks alone with `make android-contrast` using the
existing Android wrapper and just ContrastTest and DirectionTest. The
standalone target must run even when a file has its name. Root `verify`
must run it after the gate and fail if it fails. Keep the five existing
test layers, their order and their combined output untouched.

- P006 standalone contrast runs only the two named Android checks
- P006 root verification waits for the gate and propagates contrast failure

### 2M · Swipe away the mini player

R44. On Feed, a horizontal swipe of the pinned mini player can dismiss
the paused episode. A single pointer must move past Android touch slop
and release at least 40% of the card width from its start, left or right.
A thicker action outline marks a sufficient drag. It disappears if the
pointer moves back, or on interruption. Nothing moves or animates.

R45. Preserve taps on Open player and the bilingual close control. Keep
ordinary vertical Feed scrolling. Once a drag exceeds touch slop it cannot
activate either tap. A short drag, a first movement past slop dominated
by vertical motion, vertical drift greater than half the card height,
multiple pointers, cancellation or a size change must never dismiss the
episode. Keep the saved time and speed intact on all these paths.

- MiniSwipeTest.requiresHorizontalIntentAndFortyPercentOnRelease
- MiniSwipeTest.verticalOrInvalidMovementCannotBecomeADismissal
- P006 mini player reserves taps and handles only one uninterrupted swipe

### 2M · Upload progress

R46. A fresh Design guide ends with an offline upload example at 2 of
8 MB. Pause retains the confirmed bytes and hides Next part. Resume
keeps the same count. Each new part adds 2 MB once. Only completion
offers Start over, which restores the original example. Ignore stale,
duplicate or out-of-range confirmations and any while paused.

R47. Render a static ring with a whole percentage and a caption giving
the status and confirmed amount. Expose a single read-only progress
range and polite localized description. Show 100% only after the last
byte. Keep all text and actions readable at 320 dp with 200% type in
English and Hindi. No timer, storage, file selection or network.

- UploadProgressTest.pauseAndResumeKeepConfirmedBytes
- UploadProgressTest.onlyTheLastByteCompletesTheUpload
- P006 the guide appends one offline upload with reversible controls
- P006 the ring exposes localized progress without starting a transfer

### 2M · Lesson confirmation

R48. In the comparison class announce a completion only after a practice
earns credit. Show the completed lesson number and the remaining count in
one bottom card. Route its single Undo to that exact completion. Opening
another lesson, resetting, leaving the scene or undoing clears the card.
An old callback cannot change a later lesson. Closing practice without
credit gives no confirmation. Never save a notice across launches.

R49. Use the selected language, a polite announcement, a 48 dp action and
a static surface. Keep the class scrollable above the card. Reserve room
for Hindi and English at 200% text. After five seconds or the longer
Android accessibility timeout, return the regular Undo without losing
credit. Never expose both actions together.

- P006 a lesson toast belongs only to its completed exercise
- P006 the lesson toast gives one reversible bilingual announcement
- On the host finish, undo, close without credit, finish again, wait for
  expiry and use the regular action. Check both languages and text sizes.
