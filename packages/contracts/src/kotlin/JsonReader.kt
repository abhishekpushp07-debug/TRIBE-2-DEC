package dev.tribe.contracts

private const val DEEPEST = 64
private const val HEX = "0123456789abcdef"
private val NUMBER = Regex("-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?(?:[eE][+-]?[0-9]+)?")
private val ESCAPES = mapOf(
    '"' to '"', '\\' to '\\', '/' to '/', 'b' to '\b', 'f' to '\u000C', 'n' to '\n', 'r' to '\r', 't' to '\t',
)

/** Strict UTF-8 and strict JSON: a broken byte, a repeated name or text after the end is [Unreadable]. */
internal fun readJson(bytes: ByteArray): Json {
    val text = try {
        bytes.decodeToString(throwOnInvalidSequence = true)
    } catch (_: CharacterCodingException) {
        throw Unreadable("no UTF-8")
    }
    return JsonReader(text).whole()
}

private class JsonReader(private val text: String) {
    private var at = 0

    fun whole(): Json {
        val value = value(1)
        gap()
        if (at != text.length) fail()
        return value
    }

    private fun value(depth: Int): Json {
        if (depth > DEEPEST) fail()
        gap()
        return when (text.getOrNull(at)) {
            '{' -> Json.Fields(fields(depth + 1))
            '[' -> Json.Items(items(depth + 1))
            '"' -> Json.Text(quoted())
            't' -> word("true", Json.Flag(true))
            'f' -> word("false", Json.Flag(false))
            'n' -> word("null", Json.Null)
            else -> number()
        }
    }

    private fun fields(depth: Int): Map<String, Json> {
        val found = LinkedHashMap<String, Json>()
        each('}') {
            if (text.getOrNull(at) != '"') fail()
            val name = quoted()
            gap()
            if (take() != ':') fail()
            if (found.put(name, value(depth)) != null) fail()
        }
        return found
    }

    private fun items(depth: Int): List<Json> {
        val found = ArrayList<Json>()
        each(']') { found.add(value(depth)) }
        return found
    }

    /** Reads what stands between the brackets, one after each comma. */
    private inline fun each(end: Char, one: () -> Unit) {
        at++
        gap()
        if (text.getOrNull(at) == end) {
            at++
            return
        }
        while (true) {
            gap()
            one()
            gap()
            when (take()) {
                ',' -> continue
                end -> return
                else -> fail()
            }
        }
    }

    private fun quoted(): String {
        at++
        val out = StringBuilder()
        while (true) {
            val from = at
            while (at < text.length && text[at] != '"' && text[at] != '\\' && text[at] >= ' ') at++
            out.append(text, from, at)
            when (take()) {
                '"' -> return out.toString()
                '\\' -> out.append(escaped())
                else -> fail()
            }
        }
    }

    private fun escaped(): Char {
        val c = take()
        if (c != 'u') return ESCAPES[c] ?: fail()
        var code = 0
        repeat(4) {
            val digit = HEX.indexOf(take().lowercaseChar())
            if (digit < 0) fail()
            code = code * 16 + digit
        }
        return code.toChar()
    }

    private fun word(word: String, value: Json): Json {
        if (!text.startsWith(word, at)) fail()
        at += word.length
        return value
    }

    private fun number(): Json {
        val digits = NUMBER.matchAt(text, at)?.value ?: fail()
        at += digits.length
        return Json.Number(digits)
    }

    private fun gap() {
        while (at < text.length && text[at] in " \t\r\n") at++
    }

    private fun take(): Char = text.getOrNull(at++) ?: fail()

    private fun fail(): Nothing = throw Unreadable("no JSON at $at")
}
