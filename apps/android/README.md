# The Android app

One module (`app`), one activity, Compose without Material. `K` is `app/src/main/kotlin/dev/tribe/app`, `T` the same below
`app/src/test`. The design is `plan/depth/android.md`; `K/Graph.kt` lists every long-lived object.

## Run
- One test class, fast: `./gradlew :app:testDebugUnitTest --tests '*DramaTest'` (add `--daemon` while you work).
- All of it: `make verify-android` from the root. Words only: `python3 apps/android/tools/screen_copy.py`.
- Against a server: `./gradlew :app:installDebug -Ptribe.api=https://…`.
- A run without a network still works: every library, and the Android that Robolectric needs, is pinned with a checksum.

## Where things go
Each part of the app has one folder in `K` with a page for every place, and beside them, already collected in
`K/shell/Folders.kt` and `T/kit/AllScreens.kt`: `<Folder>Tables.kt` (what it keeps for a viewer), `<Folder>Settings.kt` (its
rows on the settings page), `<Folder>Links.kt` (addresses that open it), and in `T` `<Folder>States.kt` (its places in every
state). A folder never imports another one: it opens a `Screen`, or uses `K/ui`, `K/net`, `K/watch`, `K/play`.

## How to add
- **A page that loads**: `val load = held { scope -> PageLoad(scope, { graph.pages.ask { Api(it).getPublicDrama(id) } }) }`
  with `val graph = LocalGraph.current`, then `Page(R.string.drama_drama_title, state) { drama -> … }` with
  `val state by load.state.collectAsStateWithLifecycle()`. The other four states draw themselves. A page that does more has
  a state holder of its own, a plain class made in the same way; it lives as long as the page stands in its stack.
- **A place**: one line in `K/Screen.kt` (the class and its reader), one in `K/shell/ScreenPage.kt`, its states in `T`.
- **A word**: `res/values/<folder>.xml` and `res/values-hi/<folder>.xml`, the name begins with the folder.
- **A tap that must not get lost** (like, follow, save, hide): one line in `Wish` (`K/net/Wishes.kt`), then
  `graph.wishes.want(Wish.LIKE_EPISODE, id, on = true)`; draw what `graph.wishes.of(…)` says.
- **A call**: the generated client has it, `graph.api.<operation>()`. Never write an address or read JSON by hand.
- **Something of the viewer that stays**: a step in your `<Folder>Tables.kt` (steps are only added, never changed), read it
  with `graph.viewers.watch { it.db.watch("table") { … } }`.
- **A part on the player**: a composable `(PlayerRoom) -> Unit` in your folder, one line in `K/shell/PlayerParts.kt`.
- **A sheet**: `nav.show(SheetPage(R.string.…) { close -> … })`; what it asks of the player below it (hold the next episode,
  hide it from the reader) is its `room`. **One line for the person**: `nav.say(R.string.…)`.
- **A video**: `nav.play(Target(drama, episode, second))`, or `nav.play(item)` when the card already holds a `PlayItem`.
- **A colour, a size, a corner**: only in `K/ui/Galaxy.kt`.
- **A permission**: the manifest and `app/rights.txt`, with its reason.
- **Work that takes time**: `withContext(OffMain.lanes(1))`, never on the main thread.

## Tests, one example of each kind
| Kind | Example |
|---|---|
| a rule, plain JVM | `T/net/NetworkStatusTest.kt` |
| every screen of a folder: names, order, 48 dp, nothing cut, 320 to 1,280 dp, 100 and 200 percent, both languages | `T/home/HomeTest.kt` |
| a page with taps, over a server of written answers | `T/player/PlayerPageTest.kt` |
| the whole app, back and links | `T/shell/ShellTest.kt` |
| a real player with a clip and a clock that jumps | `T/play/PlayerOwnerTest.kt` |
| the viewer's database | `T/watch/ViewerDbTest.kt` |

`AppRule` is the phone of a page test: `app.show { … }`, `app.compose`, `app.server`, `app.nav`, `app.line`. Its server says
nothing until a test writes an answer: `app.server.answers("getPublicDrama")` reads
`app/src/test/resources/answers/getPublicDrama.json`, and `test/answers.test.mjs` compares each such file with the contract.
Work off the main thread runs in line, and a delay passes with `ShadowLooper.idleMainLooper(15, TimeUnit.SECONDS)`.
