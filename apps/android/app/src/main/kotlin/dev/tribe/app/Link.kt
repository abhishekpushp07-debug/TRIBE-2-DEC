package dev.tribe.app

import android.net.Uri

/** What an address of ours opens inside the app. */
internal sealed interface Arrival {
    class Page(val screen: Screen) : Arrival

    class Video(val target: Target) : Arrival
}

/** Reads an address of ours; null when it belongs to another folder. Each folder lists its rules in its `…Links.kt`. */
internal fun interface LinkRule {
    fun read(address: Uri): Arrival?
}
