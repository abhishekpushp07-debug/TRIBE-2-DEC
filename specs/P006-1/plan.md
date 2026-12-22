# Shell plan

Use the P001-A.S build shape with the P001-A.I wrapper and dependency pins.
Keep the spike SDK levels for local development pending phone measurements.
Keep route state in memory. Never accept a URL or persist a pending destination.
Keep app strings in Android resources. Only a language choice can live outside encrypted storage.
Use system sans with Devanagari fallback and a single static illustrated sky.
Record build evidence separately from phone checks. No store signing or release.
- A binding removal retains a different active login. A large screen panel can scroll beyond the viewport. Invalid saved locales fall back to system selection.

## Query storage

Use the existing session object as the callback tag. Keep one small entry for
each of the fixed landing IDs in the app cache folder. A fresh random identity
per activation prevents a process restart from reviving an old generation.
Use the existing AndroidKeyStore provisioning with a separate key alias.
Drop cache entries when the account changes. Authenticated screens will call
this boundary when P007 supplies the session. Keep the public Home offline.

Issue one ticket per request. The newest ticket owns its landing and can
publish once. Treat a denial as final even when an older success arrives.
Keep the session owner on the Application and serialize disk access. If one
file cannot be removed, try the other slots and disable disk until a full
clear succeeds. See evidence/P006-1/queries for the local build and cases.

## Drafts

Use local random IDs and one atomic file per whole draft. Keep the queued
operation inside that record. Serialize writers and guard reads by session
identity. The uploaded revision must still be current on acknowledgement.
Expose whether a save survived to disk. Leave authorization and transfer to
P007 and P012. Do not introduce a journal, a provider SDK or a new dependency.

The local encrypted record is capped at 1 MiB to bound a damaged file read.
Report memory-only for larger drafts or unreliable storage. The older PUT is
removed on a failed replacement and recovery is then disabled for the activation.
A file or key cleanup failure disables durable storage. If both fail, withhold
the next account and allow cleanup to retry. Tests exercise a late writer,
a retired store, interrupted replacement, old acknowledgements and direct lookup.
A restart still requires P007 to revalidate the personal session.

## Notification handling

Use the exact activation captured when a notification arrived. A tap clears
older requests and deferred links. A matching tap yields a new eligibility
request. All other taps yield Neutral, including one that arrives mid-switch.
This is the local resolver only. No receiver, push SDK or public link is enabled.
The combined JVM sweep uses a single seed and alternates the second account's
phone mode. See evidence/P006-1/notifications for build and contract results.

## Account changes

Only the test source set supplies a fixture login. The production caller must
revalidate the account. Use SessionWork.run for requests so that revocation
cancels only their child scopes. Keep the last push token and temporary link in
activation memory. Forget both on revocation. Drop the saved login on the IO
dispatcher before switching, retaining the existing phone binding. Record
persistent authentication only after revalidation in P007. Tests use fixture
identities and a local phone record. No provider calls or deliveries run here.

## Offline Home

Observe the default network on started screens through the Android framework
and lifecycle-runtime-compose. Initial state comes from the current network.
After handoff, ignore loss, block and capability updates for the old network.
Only a validated route with Internet capability can clear the offline message.
The launcher now declares ACCESS_NETWORK_STATE. It makes no external request.
Check the system status change and TalkBack on a real phone at integration.

## Upload resumption

The caller supplies connectivity, an authorization check and a PUT. Permit
one attempt per session. Recheck the object after the identity decision and
again when recording its result. Drop a denied operation while keeping the
draft. Preserve the idempotency key on a connection loss or a missing reply.
The JVM checks inject those responses. No upload transport is enabled.

## Home startup and export

Use the existing D-162 AndroidX benchmark and UI Automator pins. Call
ReportDrawnWhen after the phone record opens. Wait for the visible empty
Home label in either language and package dev.tribe.local. A loading title
or system dialog cannot count as a successful launch. The profile code
and test runner stay in the baselineprofile module.

Prepare a dedicated local build on a supported physical test phone. Collect
a baseline profile for launch with the Gradle baseline profile plugin. Use
the HomeStartup class on the benchmark variant to collect five cold starts.
Record the device, API level, compilation mode, startup timings and median
time to fully drawn. Keep launch failure and missing metric counts. Do not
substitute build duration, a debug APK or an emulator run for that result.

## Startup resilience

Use the open file's channel size to bound the encrypted record before
allocating the read buffer. Require the complete record and no trailing
bytes. Check the same limit on replacement before starting the atomic
write. Keep the display fallback outside the phone storage code. The
256 KiB local ceiling is a defensive implementation limit. It has not
been measured on a low-memory phone.

## Request failures

Use the resource ID in Failed at render time so a language change applies
to the current error. The generated client owns parsing under D-184.
At integration pass only HealthResult.Problem.status and .code to
ScreenState.Failed.problem, map Invalid to invalidResponse and a transport
failure to network. Preserve coroutine cancellation. The 429 and 503 cases
use the status as well as the code. Do not guess a wait duration.
Keep Home offline. The generated client and emulator call await P002-A.I
integration and the CI target described in D-195.

## Header at large sizes

Measure the title and language button at natural width using Compose
Foundation. Let a second row appear when both no longer fit. Keep space
between the two rows. Use the existing action description as the spoken
name and retain button semantics. Keep the original vertical scrolling.

For T006 on device, check English and Hindi at normal and 200% font sizes,
including split widths from 240 to 280 dp. Read the brand, language control
and panel in order using TalkBack. Activate the button, check that it
remains a single action in the other language and scroll to all content.
A build and source checks do not substitute for this pass.

## Backup and transfer

Use the Android 12 data extraction rules alongside allowBackup=false.
Keep the switch for older installations. The rules cover all nine storage
domains for each transfer type. Cache and no-backup remain local by
platform default. Do not register a custom backup agent.
See [Android Auto Backup](https://developer.android.com/identity/data/autobackup)
under “Control backup on Android 12 or higher”. An omitted mode may
permit transfer. Device transfer behavior still needs a physical check.

## Offline language and launcher support

Disable only the language split. Keep the default splits for density and ABI.
Use AndroidX Core's existing preferences extension. Keep the language
selection available if settings fail. Use the foreground vector for
the adaptive icon's monochrome layer. Check the two resource sets,
manifest, app lint and local bundle. Leave Play distribution out of scope.

Follow Galaxy Glass section 8 for Hindi ascenders and vowel marks. Use
the same line heights for both languages. Recheck 200% type on the
device under T006, especially a long Hindi failure title when offline.

## Home action visibility

Use the existing deep color under the button glass to isolate the label
from the stars. Separate the action outline from the decorative glass
rim. Model the Native Home layers in the existing contrast check using
the palette, the star opacity and the bright end of the gradient.

## Language during activity recreation

Let Compose save only the language tag for this activity. Validate the tag
at the display boundary. Keep the existing guarded, asynchronous preference
edit. Exercise both languages with a failing editor, a real Bundle and
Parcel, then a fresh MainActivity and an obsolete stored language. Verify
that a completely fresh launch reverts to the unchanged preference.

## A.1E · Local copy inventory

Read the two base resource folders from the Android main source set.
Parse XML resources before inspecting the string elements. Only the five
state labels require letters in the target script. The language action
itself names the other language. Android lint still owns build qualifiers
and format matching. The copy inventory is a fast input to make lint
and can run alone with make android-copy without an SDK or network.

## Superseded navigation

Retire the pending landing and active eligibility request together before
looking up a new route. Share that operation with the existing notification
path. Exercise pre-login, delayed verification and a late positive decision.
Check that the account and a later valid request are unaffected.

### 1P · Revision reply before settlement

Use the existing injected PUT boundary with a local queue. Reproduce a
malformed reply and retry the same operation. Bound the version by the
modified UTF-8 length prefix of the existing draft format. Share the
predicate with local draft construction, without buffering or encoding
a second copy. Leave the body, session, file format and P012 wire protocol
unchanged. Check the work with the focused UploadTest and draft policy.

## Draft byte budget

Write the same header, then encode the original text into the remaining
bounded space before opening the key. Count UTF-8 bytes instead of treating
a character as a byte. Use a committed empty revision to measure the actual
header and file overhead. Exercise a mixed Hindi and supplementary-character
body, the exact byte limit, one byte over, malformed text and a body longer
than the entire record. Verify that the encrypted file still reloads and
that a superseded pending operation cannot be restored after fallback.

## 1J and 1N · Delivery deadline (L1, $10 cap)

Carry the stored monotonic deadline with the decoded summary until the
caller can consume it. Recheck the session and pending request on return.
Keep file version, bytes, keys, storage policy and login behavior unchanged.
Advance the fixture clock while opening the key and while a completed
read awaits its caller. Use the query JVM cases only. No network or UI.

## 1P · Independent retries (L2, $9.50 cap)

At 2ddeb0f a failed head draft can take every online turn. Reproduce
with distinct queued edits and the injected sender. Reuse the draft
map's insertion order. Move only a still-pending attempted revision to
the back of the same account's queue. No extra copy, timer, disk write
or change to D-187. Check the reconnect and draft JVM cases, the new
turn cases and the bound acknowledgement receipt. P012 owns sending.

## 1F · Language settings (L2, $9.50 cap)

P006 requires a public Settings view before sign-in. Keep it inside
the scrollable Home and reuse the glass panel and actions. Persist
only the optional language preference. A null suggestion follows
Android. A separate in-memory empty value marks an explicit reset
while a previous read is in flight. Use local English and Hindi
resources, existing Android libraries and the offline native host.
No provider, account, activity or extra Android permission.

## 1F · Optional language storage (L2, $9.50 cap)

Separate one language read from the phone initialization effect. Share a
serial IO dispatcher between reads and edits so a fresh activity can
follow a queued edit. Keep only the preference handle and selected value
in the background write. Retain AndroidX asynchronous edits, saved-state
choice precedence and the separate credential path. Check a held read
and Android preference XML across fresh activities in the local host.

## 1G · Keyboard focus (L2, $9.50 cap)

Use the existing Galaxy palette and a draw-only modifier shared by
buttons and radio rows. Keep the system's input and focus handling.
Check focus on actual Home and Settings controls with native keyboard
events and the local Android host. Include Hindi at 200%, English,
Back, Retry, a focused unselected row and a touch-mode launch.

The 240 × 360 dp check exposed an offscreen Back button when the focused
Settings control moved above the existing scroll offset. Ask the parent
to reveal only the focused bounds plus the outer stroke when focus or
target size changes. Keep the full form scrollable.

The next short-window step lost keyboard focus on system Back from a
radio. Remember the previous pane while Home is mounted. Restore focus
only after leaving Settings in keyboard mode. Keep native key dispatch.

## 1P · The latest offline status (L2, $9.50 cap)

Conflate callback delivery before filtering repeated values. The
indicator describes current availability. Intermediate notifications
need no queue. Preserve registration before the initial read and keep
observation tied to the started lifecycle. Use only the offline host
and a local connectivity fixture. Hold the collector through 512
updates in both directions, change default networks and refuse a
registration. Check the bilingual Home and lifecycle on the same code.

## 1P · Suspended and captive routes (L2, $9.50 cap)

Apply the same Android capability predicate at launch and on changes.
Check the captive flag directly. Read the suspension capability only
when the SDK supports it. Keep the independent per-app block and the
existing default-route lifecycle. Use the local network fixture, the
SDK API index and Android lint. No service calls or new dependencies.

## 1O · Android response decoding

Android JsonReader is already available on every supported API level.
Use it for structure and JSON escapes. Reject relaxed literal spelling
before the reader converts the original tokens to booleans. A string is
always a string. A numeric token uses its exact decimal text. Consume
each extension without allocating its contents as a separate tree.
The cap is local to this tiny response. The network transport must
also stop reading at the first byte over the limit.

The generated GET still owns response validation. Exercise this body
reader against the exact generated Kotlin on an isolated Android host.
Verify readiness, the two declared problems, and the local message
mapping. Keep the real Android connection and CI emulator in T038.

## 1J and 1N · Remaining public lifetime

Use elapsedRealtime at begin. A public, cacheable answer has at most
max-age less the supplied Age remaining at that instant. Include the
request delay conservatively. Check this deadline inside serialized
disk access, without moving network work into that section. Keep
R38 at disk and on return. The transport supplies all Age values in
order. Repeated or combined values must not be mistaken for absence.
This projection rule does not implement a general HTTP cache. There
is no date-based heuristic and no change to live no-store responses.
Use the existing local query fixtures and an injected monotonic clock.
