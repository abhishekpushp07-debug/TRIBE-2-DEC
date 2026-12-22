# Tribe for Android: the design

K = `apps/android/app/src/main/kotlin/dev/tribe/app`. Media3 names, and rules marked (read), were looked up in the 1.11.2 classes on disk; answer shapes in the server lanes before their join and in the unfinished Kotlin generator. I ran no build: measured numbers are the tools scout's. What only a phone can show stands in section 12.

## 1. In ten lines
1. One module, one activity, one process. No framework for injection, navigation, pictures, database, HTTP or jobs: Android has what we need. Media3 is the one big library.
2. A tap on a free episode asks our API nothing. The card already holds `play {base, file, query, expires_at, spare}`.
3. At most two ExoPlayers: the episode on the screen and the next one, paused, its first picture already drawn. A swipe changes which one is heard.
4. The cover lies over the video until the first frame is out, so no page is ever black.
5. Only the next playable episode is loaded ahead, only its first seconds, only when the running one has 6 s in hand. Never a locked one.
6. The buffer grows with the watching: 10 s while the viewer may still leave, 30 s later.
7. What a person does is written on the phone first and sent later: one small SQLite file per viewer; signing out deletes it.
8. Every public page is kept with its ETag and opens without a network.
9. Rules are pure functions, tested with tables on the JVM. Screens are functions of a state.
10. Nothing is built before a pocket needs it.

## 2. Packages
| Folder | Owns | Compose |
|---|---|---|
| `K/` | `MainActivity`, `TribeApplication`, `Graph` (long-lived objects, made by hand, lazily), `Screen` (all destinations), the seam types | yes |
| `K/shell` | stacks, tabs, back, language, the sealed phone record, work per account | yes |
| `K/net` | `Http`, the binding of the generated client, saved pages, pictures, session, `Fault`, server clock, network state, wishes, switches | no |
| `K/watch` | the viewer's database: records, places, seen, hides, guest id; the meter for start and stall; crash notes | no |
| `K/play` | the engine: `PlayerOwner`, sources and cache, `Ladder`, `Loads`, ceilings, loading ahead, passes, data meter, media service, small window, sound focus | no |
| `K/player` | the page: stage, controls, gestures, timeline, captions, sheets, wall, end page | yes |
| `K/ui` | `Galaxy` (the only colours and sizes), `Cover`, `Sheet`, `Marks`, `Counts`, `Words`, `Gone`, touch feedback, wide layouts | yes |
| `K/home feed drama search channel library social comments account settings safety push links offline upload studio cast` | one part of the app each: screens and their state holder | yes |

- A screen folder never imports another screen folder: it opens a `Screen` or uses `K/ui`. `K/net`, `K/watch`, `K/play` never import Compose.
- The plan names some files twice. One home each: `Preload.kt`, `Quality.kt` in `K/play`; `Records.kt`, `Attempt.kt` in `K/watch`; one gone card, `K/ui/Gone.kt`; `Galaxy.kt` in `K/ui`.

The seams, written in lane 1 so that lanes can work side by side:

    class Address(base, query, until: Instant, spare: Address?)
    class PlayItem(drama, episode, number, open: Open)
    sealed Open      { Yes(path, address), Checking, Locked(reason), PinLock, AgeStep, NotYet(at), NeedsContact, Gone(reason) }
                     // path: the playlist at the edge, the same under every supplier
                     // Locked: never bought, ended, taken back, other account, signed out, held (VD-809.14)
    fun interface Again { suspend fun ask(item: PlayItem): Open }  // one fresh question to the page or the pass, given to PlayerOwner
    sealed PlayEvent { Tapped, FirstFrame, Moving(ms), Waiting, Paused, Sought, Ended, Left, Failed(cause) }
    sealed Fault     { Offline, WifiLogin, Slow, Busy(seconds), Refused(code, field), Gone(reason), Unreadable }

## 3. One activity, screens and back
- `MainActivity` is `singleTask` and takes every configuration change itself: a turn, a fold, a resize, the small window or a new letter size rebuild nothing and never touch the player.
- `Screen` is a sealed interface; each value is one line of text, so a stack is saved as a list of strings. The stack is about 100 lines of our own.
- Four tabs (Home, Swipe, Following, You), each with its own stack and scroll place (`SaveableStateHolder`). Search opens from Home, upload and Studio from You.
- Layers: the tab's page, the player, a sheet, one message line. The player is a layer, not a page: closing it shows the page below where it was; the small window draws this layer only. While it covers the screen the page below is not composed.
- Back has one handler and one order: sheet, player, page, first tab, then Android.
- Sheets are drawn in the same window, not as `Dialog`: same language, same protection, the video goes on.
- `Target(drama, episode, second)` is the one way in for links, alerts, shares and the media card. The newest tap wins (the counter in `SessionRoutes` stays); guests may open it.
- The activity stays `LocalContext`; a language change replaces only `LocalConfiguration` and `LocalResources`.

## 4. State
| What | Who holds it | Turn, fold, small window | Process killed | No network |
|---|---|---|---|---|
| Place in the app, scroll | stacks, `rememberSaveable` | stays | comes back | same |
| Page content | one state holder per screen, fed by the saved page | stays | from the saved copy | last copy with its time |
| Episode, second, speed, open sheet | `PlayerOwner` in the process | untouched | second from the database, at most 2 s old | buffer, downloads, then one line with retry |
| Likes, follows, lists, hides | viewer database, last wish per target | stays | stays | kept, sent once later |
| Typed text: comments, drafts, forms | viewer database, within 3 s of the last key | stays | stays | stays |
| PIN, code, birth date | memory only | stays | gone | the step stays |
| Login | sealed phone record; the 10 minute token in memory | stays | stays | stays, checked later |

State holders are plain classes with one `StateFlow`. A page has five states: loading, ready (with the time of the copy), empty, failed (a `Fault` and a retry), gone (a reason).

## 5. Net
- **The client is generated** (VD-124) into `packages/contracts/src/kotlin` and compiled as a source folder. It repeats calls itself and ends each one in `Value`, `Problem` or `NoNetwork`. It leaves open what the app fills in: `Transport` (our `Http`), `Session` (our login; ten calls with an old token cause one renewal) and the pause (`delay`). One function turns `Problem` and `NoNetwork` into a `Fault`. Unknown fields are skipped, an unknown word is `UNKNOWN`, an unreadable answer is a problem, never a crash.
- **`Http`** starts on every phone with `HttpURLConnection`, video with `DefaultHttpDataSource`. `android.net.http.HttpEngine` (Android 14; 12 and 13 with system extension 7: HTTP/2 and HTTP/3 for no extra bytes, the same `URLConnection` in the hand) stays behind a switch until VD-803.02 has measured it on a phone. `Http` keeps a deadline of its own for each call and then calls `disconnect()`: the system's time limits do not cover the wait for the head of an answer (read).
- **Waiting.** A page waits 10 s in all, repeats included, then offers the retry. No network at all is said at once, because the client's repeats alone last 7 s. The client repeats a GET by itself, but a POST without a retry key goes once; the five that do no harm when sent twice (make a pass, renew a pass, renew the session, the viewer's ticket, join the guest's history) `net` marks as safe to repeat: three more tries.
- **Busy.** An answer with `Retry-After` is never waited for inside a call. It comes back at once as `Busy(seconds)`, the page shows its busy line with the copy it has, and the same holder asks again after those seconds plus a random part of 15 s; wishes and records wait the same way. So no second gets more than a tenth of the phones (VD-803.06).
- **`Pages`** keeps each public answer as a file (address, ETag, life, server time), 20 MB, oldest out first. Private answers (home copy, inbox, lists) lie in a folder of the viewer and go with the viewer's database. The same generated call runs over two transports: `Stored` reads the file, `Fresh` asks with `If-None-Match` and turns a 304 into the stored body. Within its life 0 requests. Refreshes are spread and stop in the background.
- **Clock.** Server time (`Date` and `Age` headers, the ticket's `now`) against `elapsedRealtime`. Lives and countdowns never use the phone's clock.
- **`Pictures`** is about 120 lines, no library: the stored width (270, 360, 720, 1080) that is enlarged at most 1.2 times, decoded to the drawn size, an eighth of the heap in memory, the file in the shared store.
- **Switches and caps** are one edge file with a number; it also names the dramas stopped in the last hour. The answer to a watch record carries that number, so a phone that plays reads the file only when it changed. A playing phone that has heard no number for 45 s reads the file itself, with a random part: switches are needed most when our API does not answer. Without play it looks when a page opens and the last look is over a minute old. `net` builds the small writer too (table, staff command, worker).

## 6. Session store
- `noBackupFilesDir/phone`, AES-GCM, key in the Android key store (the code exists). Version 2 holds the device secret, account id, 180 day session, numbers bound to this phone, shared-phone mark and the wrapped key of the downloads.
- A lost key or a damaged file makes a fresh record: signed out, downloads say "Download again", free play untouched. No page waits for this file.
- Sign-in checks first and clears the other account only after the yes. A refused renewal signs out and leaves the running free episode alone.
- Every call, pass and answer carries the session it started with (`SessionWork`); a late one is dropped.
- Signing out deletes the viewer's database, the viewer's folder of `Pages`, locked downloads and the pass, and clears the shared `Pages`, `Pictures` and the play store, because their addresses hold drama ids (VD-813.07); only a free episode that is running stays. Unsent records stay, sealed with the key store's key, with that viewer's own ticket until sent, 7 days at most.
- A sign-out without a network keeps the sealed session for one purpose: renew the ticket, send the records, end the session at the server. After that, or after 7 days, it goes. Nobody can open anything with it meanwhile.
- "Shared phone" is a tick at sign-in: one minute in the background ends the session. Everybody else stays signed in.

## 7. The player
**One door.** `PlayerOwner` lives in the process. Free, pass, age step, PIN lock and gone are checked there, so feed, link, alert, next, small window and cast meet the same rule.

**Two players.** `live` and `ready` are two ExoPlayers, each on its own playback thread (on a shared one the decoder of `ready` would open on the thread that hands out the frames of `live`, read), with one bandwidth meter and one cache; each has its own `Loads` that knows its role. Android sees one: a `ForwardingSimpleBasePlayer` whose inner player is exchanged at a swipe (`setPlayer`), so there is one media card and headphone keys work.
- `live` is made when the first page has been drawn, `ready` after the first episode shows its first frame.
- A phone with one video decoder or little memory keeps both, but its `ready` opens no decoder before the swipe: the bytes wait in memory and the decoder changes hands. Leaving the surface away is not enough, because the renderer then decodes on a placeholder (read); two overrides, `shouldUsePlaceholderSurface` and `shouldUseDetachedSurface`, switch that off, and a player without a decoder still counts as ready (read).
- When Android asks for memory, `ready` and the pictures go first; the running episode is not touched.

**One swipe.**
1. `live` holds 6 s or the whole rest. Only then `ready` prepares the next playable item, paused, and draws its first frame on the surface of the page below.
2. The finger moves: that picture is already there; if not, its cover with title and number.
3. Past the middle the roles change first, then the new one plays (a playing player whose loading is refused counts as stuck after 4 s, read). The session follows, one record ends and one begins.
4. The old player keeps its episode until the new one holds 6 s: swiping back costs nothing. Later it comes from the disk at the second where it was left.
5. Quick swipes cancel each passed preparation at once. There is never a third player.

**Sources.** A playlist is opened under our own name, `tribe://p/<drama>/<package>/master.m3u8`: `CacheDataSource` over `ResolvingDataSource` over HTTP. The cache key is that name, without signature or supplier. The resolver adds base and query when a request goes out. `resolveReportedUri` must give our name back: the cache writes any other address to the disk as a redirect (read), and that one would hold the signature. A renewed pass or the second supplier acts on the next request without a new start.

**Surface.** A `SurfaceView` in a composable of our own: cheaper for the battery than a texture, right for the small window, and `setSecure(true)` from birth on a locked page, which Media3's `PlayerSurface` does not offer. It repeats that one's repair for Android 14 (`SurfaceSyncGroup`). `rememberPresentationState` says when the first frame is out; then the cover fades within 100 ms. The window's protection flag is on from the first visible pixel of a locked page to the last, so 5 can be captured while 6 is loaded.

**Buffer.** `Loads` extends `DefaultLoadControl`, whose own limits (50 s, 125 MB) are too much for a 2 GB phone: start at 0.5 s, after a stall 1.5 s; `live` up to 10 s and from the tenth watched second 30 s, 24 MB; `ready` 5 s, 6 MB.

**Errors.** Each file is tried 4 times (0.5, 1, 2 s and a random part), always within the buffer.
- *Broken or slow supplier.* A refusal, a cut, a wrong file, or a playlist, header or segment that runs 3 s and at its present speed would come later than the buffer allows, is tried once at `spare`, for this file only. If the spare delivers, the first address counts as bad for 10 minutes plus a random part of 5. If the spare is no faster it is the line: stay, one size down.
- *Ended address.* If the spare refuses too, or `until` has passed, `Again` asks once for a fresh address, at a random moment while the buffer lasts; no error card before that answer. After an emergency key change the refreshes spread over up to 5 minutes, because the old signature is good for ten.
- *Decoder.* Same second, one size smaller; the third time one plain reason.

**A slot for the sheets.** The page reads four values that an open sheet may set: its height (the video keeps its shape above it), player hidden from the screen reader, hold the next episode, latest second allowed. Their defaults change nothing. The page itself is the only one that acts on them.

**Seek.** A drag moves only the preview strip; one seek on release, the frame within 0.5 s; after a far seek the first segment is small.

**Outside the page.** `MediaSessionService` (type `mediaPlayback`); the small window opens by itself from Android 12, through `onUserLeaveHint` before; focus and headphone rules from Media3. Screen off: ceiling 270.

## 8. Quality
`Ladder` extends `AdaptiveTrackSelection`. `canSelectFormat` asks the ceiling at every segment, so a change acts from the next one without a restart. It goes up from 6 s of buffer, plans with the speed of play and never throws loaded segments away for a better size. `shouldCancelChunkLoad`, which HLS asks while a segment loads (read), gives a hanging one up before the buffer is empty. The ceiling is one pure function, the smallest of:

| Fact | Ceiling (width) |
|---|---|
| Mobile data, Auto (ruling 39) / Wi-Fi, Auto | 540 / none |
| Data saver, or Android's own / Higher | 360 / none |
| Screen width, what the decoder can carry | that size |
| Server cap for all or one model | 540, then 360 |
| Hot phone | 540 and nothing ahead, then 360 |
| Over 3% dropped frames for 5 s | one size down for this episode |
| Small window / screen off | smallest that fills it / 270 |

First size: the last known speed of this kind of network (kept 7 days), else 360 on mobile data and 540 on Wi-Fi. A metered Wi-Fi counts as mobile data.

## 9. Watch records
- The meter turns `PlayEvent`s into one open row in the viewer's database, written every 2 s (this is also the place), closed at pause, exit, end and about every 30 s with a random spread. The id is made on the phone.
- `at` and `sent` are server time, counted with `elapsedRealtime` and the number of the boot, never the phone's clock: the server corrects a row by their difference.
- When a waiting row is later than the end of the ticket, the ticket is renewed first. The answer counts the rows it dropped: `reasons.ticket` above 0 means these rows are not kept, so they stay on the phone and go out with a fresh ticket.
- A row is deleted only after the server's yes. Groups of 20, one call at a time, 0 to 30 s after the network returns, `Retry-After` obeyed; 5,000 rows and 7 days at most. A refused row never blocks the others.
- Rows belong to the viewer who watched and go out with his ticket. An episode that was only loaded ahead makes no row. The try number is made at the tap, before any call.
- `stop` in the answer ends a removed episode within 60 s. Crash notes travel in the same call.

## 10. Files for offline
- `filesDir/offline/<viewer>/<package>/`, the edge's own file names: playlist, one size, chosen sound and captions, strip, cover. The same source chain looks there first, so a download plays like any episode.
- Sealed with `AesCipherDataSink` under a data key that the key store wraps. Each file is compared with the package's checksum list; a cut costs at most 1 MB.
- Our own loop in a system job: user-started transfer from Android 14, a service with a notice before. Uploads use the same kind of job. No WorkManager.
- Life: 7 days from the last contact, measured with server time and boot time, so a clock set back gains nothing. One contact a day, spread by chance. Never the last 500 MB of the phone.
- Play store: covers and video together at most 300 MB or 5% of the free room, oldest out first.

## 11. Lists at 60 frames
Stable keys and content types; covers decoded off the main thread to the drawn size; no work in composition; glass is a tint with a rim, never a live blur over video or lists; no animation behind the player; reduced motion shows the end state at once. Nothing runs while nothing plays and no page is open.

## 12. Tests
- Plain JVM: ceilings, loading ahead, next episode (the shared `next.json`), repeats, clock, meter. The lab runs the real `Ladder` and `Loads` on a line made of numbers.
- Robolectric 4.18.1 on SDK 37: real taps, reading order, Hindi and English, 100% and 200% letters, 320 to 1,280 dp, pictures at about 1.3 s each. ExoPlayer with `FakeClock`, shadow decoders and a local server: 0.8 to 3.7 s a case; wait for the first frame right after `prepare()`, hand the surface over, never claim start times.
- One table of screens and their states feeds the every-screen check (names, order, 48 dp, nothing cut), so a new screen is checked the day it is written. It also replaces the "five strings per screen" rule.
- Tests that compare source text and defend old faults are replaced in the commit that mends the fault.
- An emulator (none here, no KVM; an emulator job ): kills, restarts, jobs, small window, protection, links, old Android versions, updates.
- Real phones (one with 2 to 3 GB, one middle one, an Indian SIM): first picture, black frames, one-decoder swipes, battery, heat, TalkBack voices, keyboards, captures, push. Until then these clauses stand as open in `plan/depth/proofs/<lane>.csv`.

## 13. Build
- Gradle 9.9.3, AGP 9.5.3, Kotlin 2.5.0, Compose BOM 2026.12.00, Media3 1.11.2 (datasource, exoplayer, hls, session, ui-compose), JDK 21; from Android 8 (26), target 37. The scout's dependency patch is the first commit, without its sample activity and service.
- Strict checksums, R8, resource shrinking, warnings as errors, lint green; "a newer version exists" moves to a weekly job. 300 KB of growth without a written reason stops the build.
- Here: under the lock, no daemon, 2 workers, `-Xmx2g`, Kotlin in-process; it still peaks at 3.3 to 3.7 GB, a release took 825 s under load.

| Measure | Now | Limit |
|---|---|---|
| Release file | 1.70 MB with Media3 and session | 5 MB of our own; the plan's 25 and 22 MB |
| Cold start, first frame / usable home | not measured | p95 1 s / 2 s; home from its copy 500 ms |
| Tap to picture, good 4G | not measured | p95 1 s, under 100 KB |
| Swipe to moving picture | not measured | p75 300 ms, p95 500 ms |
| Stopped time / late frames | not measured | 0.5% / 1% |
| Memory after 100 episodes | not measured | 250 MB |
| Data at 360 | 3.9 MB a minute from the ladder's caps | 4.0 MB |

## 14. How the builders stay apart
- The ground (VD-801 and the seams) is laid first, by one builder. It writes every destination with an empty page and gives each seam a thin body that works, so that all others can build and test at the same time. Then each seat of
  `plan/factory/units.csv` fills its own folder.
- Words live in one file for each folder (`res/values/<folder>.xml` and `values-hi`), names start with the folder.
- Four things that everybody adds to are kept as one file in each folder too, written empty by the ground and already named in the one place that collects them: the folder's tables, its screens with their states, its rows on the
  settings page, its links. So nobody edits a shared list.
- The viewer's database has no common version number: a small table `parts(folder, version)` holds one for each folder, and each folder brings its own list of steps. Steps are only added, never changed (VD-918.14).
- Hot files (manifest and its written list, Gradle files, checksums, `Screen`, `Graph`, `Galaxy`): one line for one entry, nothing else changed around it, and the change is named in the report.
- The seats `net`, `engine` and `ui` replace the thin bodies behind the seams and deliver early and often; the others take their newest state into their own branch before each new stage (their brief says from where).
- Where a pocket names a server or web file, the phone seat builds the phone half. A small server part that is missing is built too when it is under an hour.
- `needs` in the plan means built, not proved: a proof that waits for a phone stops nobody.

## 15. Decisions behind this design
- HTTP client: the phone's own. HttpURLConnection everywhere at first, HttpEngine behind a switch until it is measured on a phone. OkHttp (D-180) only if VD-803.02 shows a first segment at least 10% faster.
- Files the plan names in two folders: K/play holds rules without Compose, K/player the screens. Preload and Quality live in K/play, Records and Attempt in K/watch, one Gone card and Galaxy in K/ui, rows in K/home, the swipe feed in K/feed.
- Media3 version: 1.11.2, not the 1.11.1 that VD-801.04 names. Its limit of 800 KB is read as player, HLS and surface; the session part is measured apart (842 KB with it, 743 KB without).
- 'One player object' (VD-818.01) against 'two decoders' (VD-805.06): two ExoPlayers behind one owner and one player that Android sees.
- Phones with one decoder or little memory: both players stay, but the ready one opens no decoder before the swipe (two overrides in the video renderer, read in the classes, still to be shown on such a phone). If that fails: one player and the first segment from the disk. Media3's PlayerPool, rememberPooledPlayer and DefaultPreloadManager are not used, because two named players say more simply who keeps the old episode.
- Capture protection: our own SurfaceView with setSecure on every locked page, and the window flag from the first visible pixel of a locked page to the last.
- Data saver: ruling 39 wins over VD-314.03 and VD-806.19. Mobile data starts on Auto with a ceiling of 540, first size 360, and the saver (360) is offered in one tap. The two pockets are reworded.
- First segment: ask the media lane to cut it at 2 s and the rest at 6 s before the first real uploads. Otherwise loading ahead costs a whole 6 s segment (about 386 KB at 360) and VD-314.06 cannot hold.
- Storage: one framework SQLite file per viewer, no Room, no DataStore. QueryCache, QueryFiles, DraftFiles, HealthBody and QualitySession go, and the racing QueryAgeTest with them; the If-Match rule and the single operation id of DraftStore stay.
- Navigation: our own stack of about 100 lines, four tabs, the player as a layer, sheets inside the window. No library.
- Pictures and jobs: our own loader instead of Coil, system jobs instead of WorkManager.
- Shape of the video: the whole picture by default, one strip below for title and bar. Fill, at most 8% cut a side, is the viewer's choice and is kept. The strip numbers of VD-210.21 are tested with Fill on.
- Staying signed in: rulings 21, 23 and 24 win over docs/design/sign-in.md. 180 days by default; 'shared phone' is a tick.
- Unsent watch records after sign-out: they stay with that viewer's own ticket for up to 7 days. An open upload is found again by asking the server.
- Screen off: ceiling 270 with the decoder on a placeholder surface. Measure the battery in VD-818.12 first. Switching the picture track off would probably load 540, the first entry of the list; that is concluded, not tested.
- Switches and caps: one number in the answer to a watch record; the file is read at the edge only when the number changed or none came for 45 s. VD-918.06 wants 60 s, and a poll every minute from a million phones would cost battery and requests.
- An independent reader went through this design with the pockets on 22 December: twelve larger and six smaller remarks, all taken in above. What could not be shown without a phone stays open in section 12.
- The last seat (`proof-on-phones`) runs alone, so its pockets may touch every folder (sign-out list VD-814.11, plain mode VD-918.16, start picture VD-824.04).
- Generated client: its shape of 22 December, 16:30 (Transport, Session, Answer, repeats) fits as it is. ETag, clock and offline copies go into our Transport. One wish for lane clients: leave out one unreadable list item instead of refusing the whole list, as ListForm does today.
- Glass demo: its good parts are lifted into K/ui, then the demo is deleted by the seat `ui`. The rule of five strings per screen is replaced by the table of screens and their states.
- The 105 old Node tests: those that pin source text are replaced by behaviour tests in the same commit, test-names.json goes, the rest runs in make verify-android.
- Package name (OA-04) and signing key: the owner decides before lane alerts starts, because the site file and Firebase hang on them. Until then dev.tribe.local.
- Push: Firebase messaging only, taken after measuring that it stays under 600 KB. Phones without Google services use the bell list. Casting comes last.
- Second video codec: none at launch (rulings 2 and 51). VD-210.16 is shown with planted decoder answers only.
- Sign-in code and voice search: Android's own autofill for codes and the phone's own speech dialog. No SMS right, no microphone right, no library.
- Near-duplicate pockets (805.01-.06 and .12 with 315, 806.07 with 313.11, 805.15-.17 with 406, 810.09 with 405.09, 809.06 with 409.10, 804.09 with 317.07 and .08) are shown by one test each that names both.
- A pocket whose file belongs to another lane of the same wave moves to its own lane's folder: VD-804.22 is built in K/play, not in K/net.
