package dev.tribe.contracts

/** A JSON value as it came. A number keeps its digits, so nothing is rounded on the way through. */
sealed interface Json {
    data object Null : Json

    data class Flag(val value: Boolean) : Json

    data class Number(val digits: String) : Json

    data class Text(val value: String) : Json

    data class Items(val values: List<Json>) : Json

    data class Fields(val values: Map<String, Json>) : Json
}

/** Something came that this app cannot read. It is told as a problem and never as a crash. */
internal class Unreadable(why: String) : Exception(why)

/** The value as JSON text. */
internal fun Json.encoded(): String = StringBuilder().also { it.add(this) }.toString()

private fun StringBuilder.add(json: Json) {
    when (json) {
        Json.Null -> append("null")
        is Json.Flag -> append(json.value)
        is Json.Number -> append(json.digits)
        is Json.Text -> addText(json.value)
        is Json.Items -> addAll(json.values, "[]") { add(it) }
        is Json.Fields -> addAll(json.values.entries, "{}") { (name, value) ->
            addText(name)
            append(':')
            add(value)
        }
    }
}

private fun <T> StringBuilder.addAll(values: Collection<T>, ends: String, one: (T) -> Unit) {
    append(ends.first())
    values.forEachIndexed { i, value ->
        if (i > 0) append(',')
        one(value)
    }
    append(ends.last())
}

private fun StringBuilder.addText(text: String) {
    append('"')
    for (c in text) {
        when {
            c == '"' || c == '\\' -> append('\\').append(c)
            c < ' ' -> append("\\u").append(c.code.toString(16).padStart(4, '0'))
            else -> append(c)
        }
    }
    append('"')
}
