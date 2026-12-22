package dev.tribe.app.net

import dev.tribe.app.Fault
import dev.tribe.app.watch.Viewers
import dev.tribe.app.watch.WishRow
import dev.tribe.contracts.Answer
import dev.tribe.contracts.Ask
import dev.tribe.contracts.Calls
import dev.tribe.contracts.Json
import dev.tribe.contracts.Signed
import dev.tribe.contracts.nothing
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow

/**
 * What a person can want of a thing. The server keeps each at one address: PUT means yes, DELETE means no, and saying it
 * twice changes nothing. A new wish is one line here.
 */
internal enum class Wish(private val before: String, private val after: String = "", val withBody: Boolean = true) {
    LIKE_EPISODE("/api/v1/me/episodes/", "/like", withBody = false),
    LIKE_COMMENT("/api/v1/me/comments/", "/like", withBody = false),
    LIKE_DRAMA("/api/v1/me/dramas/", "/like"),
    SAVE_DRAMA("/api/v1/me/dramas/", "/save"),
    FOLLOW_DRAMA("/api/v1/me/dramas/", "/follow"),
    FOLLOW_CHANNEL("/api/v1/me/channels/", "/follow"),
    HIDE_DRAMA("/api/v1/me/hides/dramas/"),
    HIDE_CHANNEL("/api/v1/me/hides/channels/");

    fun path(target: String): String = "$before$target$after"
}

/** A wish that the server did not take: the page takes the mark back and says one sentence. */
internal class Refused(val wish: Wish, val target: String, val fault: Fault)

/**
 * Likes, follows, lists and hides. A tap is written on the phone first and shows at once; it is sent when there is a line
 * and a person, once, and only the last wish for a target. The sender runs at [send].
 */
internal class Wishes(private val viewers: Viewers, private val calls: Calls) {
    private val refusals = MutableSharedFlow<Refused>(extraBufferCapacity = 16)
    val refused: SharedFlow<Refused> = refusals.asSharedFlow()

    suspend fun want(wish: Wish, target: String, on: Boolean) = viewers.now().wishes.put(wish.name, target, on)

    /** The last wish of this viewer, sent or not; null when he never said anything on this phone. */
    fun of(wish: Wish, target: String): Flow<Boolean?> = viewers.watch { it.wishes.watch(wish.name, target) }

    /** Sends what waits, one after the other. False: the line broke or the server was busy, and the rest still waits. */
    suspend fun send(): Boolean {
        val rows = viewers.now().wishes
        for (row in rows.waiting()) {
            val wish = Wish.entries.find { it.name == row.kind } ?: continue
            when (val answer = calls.ask(row.ask(wish), nothing)) {
                is Answer.Value -> rows.sent(row)
                is Answer.NoNetwork -> return false
                is Answer.Problem -> when (val fault = answer.fault()) {
                    is Fault.Busy -> return false
                    else -> {
                        rows.drop(row)
                        refusals.emit(Refused(wish, row.target, fault))
                    }
                }
            }
        }
        return true
    }
}

private fun WishRow.ask(wish: Wish): Ask {
    val body = Json.Fields(emptyMap()).takeIf { on && wish.withBody }
    return Ask(if (on) "PUT" else "DELETE", wish.path(target), Signed.ALWAYS, body = body)
}
