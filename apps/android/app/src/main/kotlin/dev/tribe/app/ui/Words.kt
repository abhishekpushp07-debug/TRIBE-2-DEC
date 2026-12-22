package dev.tribe.app.ui

import android.content.res.Resources
import android.icu.text.RelativeDateTimeFormatter
import android.icu.util.ULocale
import dev.tribe.app.R
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

// Values as words, in the language of these resources: `LocalResources.current.ago(at, now)`.

private val Resources.language: Locale get() = configuration.locales[0]

/** A place in an episode, `1:05`. */
internal fun place(ms: Long): String {
    val seconds = ms.coerceAtLeast(0) / 1000
    return String.format(Locale.ROOT, "%d:%02d", seconds / 60, seconds % 60)
}

/** How long an episode is: whole minutes, under one minute the seconds. */
internal fun Resources.length(ms: Long): String {
    val seconds = (ms / 1000).toInt()
    return if (seconds < 60) getString(R.string.ui_words_seconds, seconds)
    else getString(R.string.ui_words_minutes, (seconds + 30) / 60)
}

/** How long ago [at] was; from a week on the day itself. [now] is the server's clock. */
internal fun Resources.ago(at: Instant, now: Instant): String {
    val passed = Duration.between(at, now)
    val words = RelativeDateTimeFormatter.getInstance(ULocale.forLocale(language))
    val last = RelativeDateTimeFormatter.Direction.LAST
    return when {
        passed < Duration.ofMinutes(1) -> getString(R.string.ui_words_now)
        passed < Duration.ofHours(1) ->
            words.format(passed.toMinutes().toDouble(), last, RelativeDateTimeFormatter.RelativeUnit.MINUTES)
        passed < Duration.ofDays(1) ->
            words.format(passed.toHours().toDouble(), last, RelativeDateTimeFormatter.RelativeUnit.HOURS)
        passed < Duration.ofDays(7) ->
            words.format(passed.toDays().toDouble(), last, RelativeDateTimeFormatter.RelativeUnit.DAYS)
        else -> day(at)
    }
}

/** A day as this language writes it, at the place where the phone is. */
internal fun Resources.day(at: Instant): String =
    DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withLocale(language).format(at.atZone(ZoneId.systemDefault()))
