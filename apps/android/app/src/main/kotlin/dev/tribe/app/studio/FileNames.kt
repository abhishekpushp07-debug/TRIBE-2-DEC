package dev.tribe.app.studio

import java.text.Normalizer

/**
 * What the name of a file tells about its episode. Without a [number] it either names none or, when [doubtful], more than
 * one: which of them is meant, only the creator knows.
 */
internal data class FileName(
    val number: Int?,
    val season: Int? = null,
    val title: String = "",
    val doubtful: Boolean = false,
)

/** The most episodes that a drama can hold. */
internal const val MOST_EPISODES = 500

/** Reads `ep1`, `Episode 01`, `E10 final`, `1-2` (season and episode), `S2E03`, `भाग ७` and the like. It never guesses. */
internal fun readFileName(file: String): FileName {
    val whole = plain(file)
    if (CAMERA.containsMatchIn(whole)) return FileName(null)
    val plain = NOISE.fold(whole) { text, noise -> noise.replace(text, " ") }.trim()
    val found = SEASON.find(plain) ?: PAIR.find(plain) ?: return byWord(plain)
    return named(plain, found, found.whole(2), found.whole(1))
}

/** The number beside a word such as "episode"; without the word the only number there is. */
private fun byWord(plain: String): FileName {
    val beside = (AFTER_WORD.findAll(plain) + BEFORE_WORD.findAll(plain)).toList()
    val all = beside.ifEmpty { NUMBER.findAll(plain).toList() }
    val first = all.firstOrNull() ?: return FileName(null)
    val one = all.all { it.whole(1) == first.whole(1) }
    return if (one) named(plain, first, first.whole(1), null) else FileName(null, doubtful = true)
}

private fun named(plain: String, found: MatchResult, number: Int, season: Int?): FileName {
    val rest = plain.substring(found.range.last + 1)
    if (GOES_ON.containsMatchIn(rest) || number !in 1..MOST_EPISODES) return FileName(null, doubtful = true)
    return FileName(number, season, rest.replace(BETWEEN, " ").trim().take(LONGEST_TITLE))
}

/** Without its ending, in the digits and the spaces that the rules below know. */
private fun plain(file: String): String =
    Normalizer.normalize(file.replace(ENDING, ""), Normalizer.Form.NFC)
        .map { if (it.isDigit()) '0' + it.digitToInt() else it }
        .joinToString("").replace('_', ' ').trim()

private fun MatchResult.whole(group: Int) = groupValues[group].toInt()

private fun rule(text: String) = Regex(Normalizer.normalize(text, Normalizer.Form.NFC), RegexOption.IGNORE_CASE)

private const val LONGEST_TITLE = 120
private const val WORD =
    "(?:episodes?|episod|epis?|ep|e|part|pt|chapter|ch|kadi|bhag|एपिसोड|एपीसोड|ऐपिसोड|एपि|कड़ी|भाग|पार्ट|अध्याय)"
private const val START = "(?<![\\p{L}\\p{M}\\p{N}])"
private const val WHOLE = "(\\d{1,4})(?!\\d)"

private val ENDING = Regex("\\.[A-Za-z][A-Za-z0-9]{1,4}$")
private val BETWEEN = Regex("[\\s\\-–.,|()\\[\\]{}#~:]+")

private val SEASON = rule("$START(?:season|s|सीज़न|सीजन)[ .-]*(\\d{1,2})[ .,-]*(?:$WORD[ .#:-]*)?$WHOLE")
private val PAIR = rule("^[(\\[]?([1-9])\\s?[-x]\\s?$WHOLE(?!\\s?[-x]\\s?\\d)")
private val AFTER_WORD = rule("$START$WORD[ .#:(\\[-]*$WHOLE")
private val BEFORE_WORD = rule("$START$WHOLE ?(?:st|nd|rd|th|वाँ|वां|वीं)?[ .-]*$WORD(?![\\p{L}\\p{M}\\p{N}])")
private val NUMBER = rule("(?<!\\d)$WHOLE")

/** A second number, half a number or a part of an episode: `ep12-13`, `ep 3.5`, `ep7a`. */
private val GOES_ON = rule("^(?:\\s?(?:[-–&+,/.]|to|and|se|से|और)\\s?\\d|\\s?[a-d](?![\\p{L}\\p{M}\\p{N}]))")

/** A name that a camera or a chat gave: its number counts pictures, not episodes. */
private val CAMERA = rule("^(?:img|vid|mvi|dsc[nf]?|gopr|g[xh]|pxl|mov|dji|whatsapp|screen|record|video)[ -]*[a-z ]*\\d{3,}|^\\d{9,}")

/** Dates, times, sizes, kinds of file, versions and copies, which are no episode. */
private val NOISE = listOf(
    "(?<!\\d)(?:19|20)\\d\\d[-. ]?[01]\\d[-. ]?[0-3]\\d(?!\\d)",
    "(?<!\\d)[0-3]?\\d[-. ][01]?\\d[-. ](?:19|20)\\d\\d(?!\\d)",
    "(?<!\\d)\\d{3,4} ?[x×] ?\\d{3,4}(?!\\d)",
    "(?<!\\d)\\d{3,4}p(?![\\p{L}\\p{N}])",
    "(?<!\\d)\\d{2,3} ?fps(?![\\p{L}\\p{N}])",
    "$START[248]k(?![\\p{L}\\p{N}])",
    "$START[hx][. ]?26[45](?!\\d)",
    "$START(?:v|ver|version|take)[ .]?\\d{1,2}(?!\\d)",
    "(?<=\\d[^()]{0,80})\\(\\d{1,2}\\)\\s*$",
    " ?(?:of|में से) ?\\d{1,3}(?!\\d)",
    "$START(?:final|copy|export|edit(?:ed)?|u?hd|fhd|vertical)(?![\\p{L}\\p{M}\\p{N}])",
).map(::rule)
