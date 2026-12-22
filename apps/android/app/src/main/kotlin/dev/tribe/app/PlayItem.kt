package dev.tribe.app

import java.time.Instant

/**
 * Where the files of one package lie until [until]: every file is [base] (it ends with a slash), its name and [query] (the
 * signature, without a question mark). [spare] is the same package at the second supplier.
 */
internal class Address(val base: String, val query: String, val until: Instant, val spare: Address? = null) {
    fun file(name: String): String = if (query.isEmpty()) base + name else "$base$name?$query"

    // A signature never stands in a log.
    override fun toString(): String = "Address($base)"
}

/**
 * One episode as the player takes it. A card, a feed row and an answer about a drama can each make one, so a tap on a free
 * episode asks the server nothing.
 */
internal class PlayItem(
    val drama: String,
    val episode: String,
    val number: Int,
    val open: Open,
    val face: Face = Face(),
) {
    fun with(open: Open) = PlayItem(drama, episode, number, open, face)

    override fun toString(): String = "PlayItem($episode)"
}

/** What a person sees of an episode before its first picture, and on the media card. */
internal class Face(val title: String = "", val cover: Picture? = null, val lengthMs: Long? = null)

/** A stored picture in several widths; `address.file("720.jpg")` is one of them. */
internal class Picture(val address: Address, val widths: List<Int> = COVER_WIDTHS) {
    companion object {
        val COVER_WIDTHS = listOf(270, 360, 720, 1080)
    }
}

/** May this episode play for this viewer now? The player asks this and nothing else, whoever opened it. */
internal sealed interface Open {
    /** [path] is the playlist at the edge, `p/<drama>/<package>/master.m3u8`: the same under every supplier. */
    class Yes(val path: String, val address: Address) : Open

    /** The answer is on its way; the page shows the cover. */
    data object Checking : Open

    /** The wall stands before it. */
    data class Locked(val reason: LockedReason = LockedReason.NEVER_BOUGHT) : Open

    /** The PIN lock of this phone stands before it. */
    data object PinLock : Open

    /** The drama asks once whether the viewer is old enough. */
    data object AgeStep : Open

    /** It comes out at this moment of the server's clock. */
    data class NotYet(val at: Instant) : Open

    /** A download that has not heard from the server for too long. */
    data object NeedsContact : Open

    data class Gone(val reason: GoneReason) : Open
}

/** Why the wall stands before an episode. */
internal enum class LockedReason { NEVER_BOUGHT, ENDED, TAKEN_BACK, OTHER_ACCOUNT, SIGNED_OUT, HELD }

/** Why something is not there any more. */
internal enum class GoneReason {
    CREATOR,
    RULES,
    LEGAL,
    UNAVAILABLE;

    companion object {
        /** The server's word. One that came after this app, or none at all, is the plain "not available". */
        fun of(word: String?): GoneReason = when (word) {
            "withdrawn" -> CREATOR
            else -> entries.find { it.name.equals(word, ignoreCase = true) } ?: UNAVAILABLE
        }
    }
}

/**
 * One fresh question about one episode, to the page of its drama or to the pass: for an address that has ended, a lock
 * that may have opened, a premiere that has begun. [PlayItem.open] is what was known before.
 */
internal fun interface Again {
    suspend fun ask(item: PlayItem): Open
}
