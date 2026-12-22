package dev.tribe.app.play

import android.app.Application
import android.content.ContextWrapper
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Looper
import android.os.SystemClock
import androidx.test.core.app.ApplicationProvider
import dev.tribe.app.Again
import dev.tribe.app.Graph
import dev.tribe.app.Open
import dev.tribe.app.Outside
import dev.tribe.app.PlayItem
import dev.tribe.app.Target
import dev.tribe.app.kit.MemoryVault
import dev.tribe.app.net.Http
import dev.tribe.app.net.Network
import java.io.File
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExecutorCoroutineDispatcher
import kotlinx.coroutines.async
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowNetworkCapabilities

private val LINE = listOf(
    NetworkCapabilities.NET_CAPABILITY_INTERNET,
    NetworkCapabilities.NET_CAPABILITY_VALIDATED,
    NetworkCapabilities.NET_CAPABILITY_NOT_SUSPENDED,
)
private val START = Instant.parse("2026-12-22T06:30:00Z")

/** The time of the server in these tests: it moves only with the clock of the phone. */
internal fun serverTime(): Instant = START.plusMillis(SystemClock.elapsedRealtime())

/**
 * The app's own parts on one phone. Its time stands still until the test lets some [pass]. Two phones with one [name] are
 * the same one before and after a restart.
 */
internal class TestPhone(http: Http, lengthMs: Long = 90_000, name: String = "one") {
    private val app = OnePhone(ApplicationProvider.getApplicationContext<Application>(), name)
    val player = HandPlayer(lengthMs)
    val graph = Graph(app, Outside(http, "https://server.test", vault = { MemoryVault() }, player = { _, _ -> player }))
    private val door = Door(graph.pages, graph.viewers::now)

    /** What a grant says of an episode for which the public answer names no address; null: there is none. */
    var grant: (PlayItem) -> Open? = { null }
    private val again = Again { grant(it) ?: door.ask(it) }
    val owner = PlayerOwner(Sources(videoHttp()), door, again, graph.clock, graph.scope) { player }
    val follows = WhatFollows(owner, graph.autoplay, graph.others) { RunningDrama(it, graph.pages, again) }
        .also { it.start(graph.scope) }
    val after: After? get() = follows.after.value

    /** The numbers of the episodes that showed a picture. */
    val played: List<Int> get() = player.seen.map { (episode, _) -> episode.substringAfter("-e").toInt() }

    /** What the player stands on: `d1 3 PLAYING`. */
    val now: String get() = owner.state.value.run { "${target?.drama} ${item?.number} $phase" }

    init {
        line(Network.OPEN)
    }

    /** Puts the phone on another line: Wi-Fi, mobile data or none. */
    fun line(kind: Network) {
        val seen = ShadowNetworkCapabilities.newInstance()
        val has = when (kind) {
            Network.OPEN -> LINE + NetworkCapabilities.NET_CAPABILITY_NOT_METERED
            Network.METERED -> LINE
            else -> emptyList()
        }
        has.forEach(shadowOf(seen)::addCapability)
        val service = app.getSystemService(ConnectivityManager::class.java)
        val network = checkNotNull(service.activeNetwork)
        shadowOf(service).setNetworkCapabilities(network, seen)
        shadowOf(service).networkCallbacks.forEach { it.onCapabilitiesChanged(network, seen) }
        settle()
        check(graph.network.value == kind) { "the line is ${graph.network.value}" }
    }

    fun open(drama: String, episode: Int) {
        owner.open(Target(drama, episode))
        settle()
    }

    /** What the page does when a finger or a button asks for it. */
    fun <T> does(what: suspend () -> T): T {
        val done = graph.scope.async { what() }
        settle()
        @Suppress("OPT_IN_USAGE")
        return done.getCompleted()
    }
}

/** The files of one phone apart from those of the others. */
private class OnePhone(app: Application, private val name: String) : ContextWrapper(app) {
    override fun getCacheDir() = File(super.getCacheDir(), name).apply(File::mkdirs)

    override fun getNoBackupFilesDir() = File(super.getNoBackupFilesDir(), name).apply(File::mkdirs)
}

/** Lets time go by, [step] seconds at once; whatever a step starts is finished before the next one. */
internal fun pass(seconds: Int, step: Int = 1) = repeat(seconds / step) {
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(step.toLong()))
    settle()
}

/** Waits until nothing runs any more, on the main thread and behind it. */
internal fun settle() {
    val main = shadowOf(Looper.getMainLooper())
    do {
        main.idle()
        while (behindIsBusy()) Thread.sleep(0, 100_000)
    } while (!main.isIdle)
}

/** The threads behind the main one count what they were given, so nothing is missed on a busy machine. */
private fun behindIsBusy(): Boolean {
    val state = (Dispatchers.Default as ExecutorCoroutineDispatcher).executor.toString()
    return listOf("blocking tasks = 0,", "global CPU queue size = 0,", "CPUs acquired = 0").any { it !in state }
}
