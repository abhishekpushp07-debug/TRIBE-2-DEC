package dev.tribe.app.play

import dev.tribe.app.net.Network
import dev.tribe.app.watch.Viewers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

/**
 * Whether the end of an episode starts the next one. The viewer chooses it, and it is kept with his own things. Without a
 * touch it goes on for 30 minutes on mobile data and for 4 hours on Wi-Fi (ruling 7); then the end waits for a tap.
 */
internal class Autoplay(private val viewers: Viewers, private val phone: Phone) {
    /** What the phone knows of the person who holds it. */
    internal interface Phone {
        val network: Network

        /** A screen reader speaks: nothing may start while it reads. */
        val reader: Boolean

        /** Milliseconds since the phone started. */
        fun elapsed(): Long
    }

    private var touched = phone.elapsed()

    val on: Flow<Boolean> = viewers.watch { it.settings.watch(NAME) }.map { it != OFF }

    /** Nobody has touched the phone for so long that nobody may be there. */
    val alone: Boolean
        get() = phone.elapsed() - touched >= if (phone.network == Network.METERED) MOBILE_MS else WIFI_MS

    /** Somebody is there: a finger, a key, a button of the headphones. */
    fun touch() {
        touched = phone.elapsed()
    }

    suspend fun starts(): Boolean = !phone.reader && on.first()

    suspend fun choose(on: Boolean) = viewers.now().settings.keep(NAME, if (on) ON else OFF)

    private companion object {
        const val NAME = "autoplay"
        const val ON = "on"
        const val OFF = "off"
        const val MOBILE_MS = 30 * 60_000L
        const val WIFI_MS = 4 * 60 * 60_000L
    }
}
