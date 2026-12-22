package dev.tribe.app.net

import java.time.DateTimeException
import java.time.Instant
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter

/**
 * What time the server has. Lives, countdowns and releases use this clock: a phone clock that is wrong or that somebody
 * changes moves nothing. Before the first answer it can only say what the phone says.
 */
internal class ServerClock(
    /** Milliseconds since the phone started; nobody can turn it back. */
    val elapsed: () -> Long,
    private val phone: () -> Long = System::currentTimeMillis,
) {
    @Volatile
    private var ahead: Long? = null

    fun now(): Instant = Instant.ofEpochMilli(ahead?.plus(elapsed()) ?: phone())

    /** The time inside an answer that was made just now, for example a ticket's `now`. */
    fun hear(now: Instant) {
        ahead = now.toEpochMilli() - elapsed()
    }

    /** An answer from a cache was made [HttpReply] `age` seconds ago. */
    fun hear(reply: HttpReply) {
        val date = reply["date"]?.let(::httpDate) ?: return
        hear(date.plusSeconds(reply["age"]?.toLongOrNull() ?: 0))
    }
}

private fun httpDate(text: String): Instant? = try {
    ZonedDateTime.parse(text, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant()
} catch (_: DateTimeException) {
    null
}
