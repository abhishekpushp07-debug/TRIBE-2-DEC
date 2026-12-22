package dev.tribe.app

import android.content.Context
import android.os.SystemClock
import android.view.accessibility.AccessibilityManager
import androidx.media3.exoplayer.ExoPlayer
import dev.tribe.app.net.Doors
import dev.tribe.app.net.Http
import dev.tribe.app.net.Network
import dev.tribe.app.net.Pages
import dev.tribe.app.net.PhoneHttp
import dev.tribe.app.net.PhoneSession
import dev.tribe.app.net.Pictures
import dev.tribe.app.net.SavedPages
import dev.tribe.app.net.Server
import dev.tribe.app.net.ServerClock
import dev.tribe.app.net.Vault
import dev.tribe.app.net.Wishes
import dev.tribe.app.net.networkState
import dev.tribe.app.play.Autoplay
import dev.tribe.app.play.Door
import dev.tribe.app.play.OtherDramas
import dev.tribe.app.play.PlayerOwner
import dev.tribe.app.play.RunningDrama
import dev.tribe.app.play.Sources
import dev.tribe.app.play.WhatFollows
import dev.tribe.app.play.makePlayer
import dev.tribe.app.play.videoHttp
import dev.tribe.app.shell.Language
import dev.tribe.app.shell.PhoneVault
import dev.tribe.app.shell.SessionRoutes
import dev.tribe.app.shell.TABLES
import dev.tribe.app.shell.ViewerDrafts
import dev.tribe.app.watch.Meter
import dev.tribe.app.watch.Viewers
import dev.tribe.contracts.Api
import java.io.File
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext

/** What a test puts in the place of the outside world. The defaults are the phone itself. */
internal class Outside(
    val http: Http = PhoneHttp(),
    val host: String = BuildConfig.API,
    val elapsed: () -> Long = SystemClock::elapsedRealtime,
    val network: (Context, CoroutineScope) -> StateFlow<Network> = ::networkState,
    val vault: (Context) -> Vault = ::PhoneVault,
    val player: (Context, Sources) -> ExoPlayer = ::makePlayer,
)

/**
 * The long-lived objects of the app, made by hand, each when it is first asked for. A new one is one line here. A page takes
 * what it needs from [LocalGraph] and hands it to its state holder.
 */
internal class Graph(val app: Context, private val outside: Outside = Outside()) {
    /** Lives as long as the process, on the main thread. */
    val scope: CoroutineScope = MainScope()
    val language: Language by lazy { Language(app, scope) }
    val network: StateFlow<Network> by lazy { outside.network(app, scope) }
    val clock: ServerClock by lazy { ServerClock(outside.elapsed) }
    val server: Server by lazy { Server(outside.http, outside.host, clock) }
    val session: PhoneSession by lazy { PhoneSession(outside.vault(app), Around(), server) }

    /** The signed calls; a public page goes through [pages] instead. */
    val api: Api by lazy { Api(server.calls(session)) }
    val pages: Pages by lazy { Pages(server, shared, ::ownPages, session) { network.value } }
    val pictures: Pictures by lazy { Pictures(outside.http) { File(app.cacheDir, "pictures") } }
    val viewers: Viewers by lazy { Viewers(app, TABLES, session::open) }
    val wishes: Wishes by lazy { Wishes(viewers, server.calls(session)) }
    val sessions: SessionRoutes by lazy { SessionRoutes(ViewerDrafts(viewers), nowMillis = outside.elapsed) }
    val door: Door by lazy { Door(pages, viewers::now) }
    val player: PlayerOwner by lazy {
        val sources = Sources(videoHttp())
        PlayerOwner(sources, door, again = door, clock, scope) { outside.player(app, sources) }
            .also { Meter(it.events, viewers::now).start(scope) }
    }

    val autoplay: Autoplay by lazy { Autoplay(viewers, InHand()) }
    val others: OtherDramas by lazy { OtherDramas(pages, viewers) }

    /** The player page asks for it, and from then on it goes on without a page. */
    val follows: WhatFollows by lazy {
        WhatFollows(player, autoplay, others) { RunningDrama(it, pages, door) }.also { it.start(scope) }
    }

    private val door by lazy { Door(pages, viewers::now) }
    private val shared by lazy { SavedPages { File(app.cacheDir, "pages") } }

    private suspend fun ownPages(): SavedPages {
        val name = viewers.now().name
        return own?.takeIf { it.first == name }?.second
            ?: SavedPages { File(app.noBackupFilesDir, "pages-$name") }.also { own = name to it }
    }

    @Volatile
    private var own: Pair<String, SavedPages>? = null

    private inner class InHand : Autoplay.Phone {
        override val network get() = this@Graph.network.value
        override val reader
            get() = app.getSystemService(AccessibilityManager::class.java)?.isTouchExplorationEnabled == true

        override fun elapsed() = outside.elapsed()
    }

    /** What a change of person means for everybody who holds something of his. */
    private inner class Around : Doors {
        override suspend fun enter(account: String?, shared: Boolean) = withContext(Dispatchers.Main.immediate) {
            if (account == null) sessions.signOut() else sessions.signIn(account, personal = !shared) { account }
            viewers.enter(account)
        }

        override suspend fun leave() {
            pages.clear()
            pictures.clear()
            viewers.forget()
        }
    }
}
