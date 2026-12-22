package dev.tribe.contracts

import java.time.DateTimeException
import java.time.Instant
import java.time.OffsetDateTime

/** A moment as the server wrote it, for example 2026-12-22T18:30:00.000Z. */
@JvmInline
value class Moment(val text: String) {
    /** Milliseconds since 1970, or null when the text is no moment. */
    val millis: Long?
        get() = try {
            OffsetDateTime.parse(text).toInstant().toEpochMilli()
        } catch (_: DateTimeException) {
            null
        }

    companion object {
        fun of(millis: Long): Moment = Moment(Instant.ofEpochMilli(millis).toString())
    }
}

/** A day of the calendar without a time, for example 1990-05-14. */
@JvmInline
value class Day(val text: String)
