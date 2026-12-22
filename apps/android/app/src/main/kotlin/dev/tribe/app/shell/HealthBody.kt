package dev.tribe.app.shell

import android.util.JsonReader
import android.util.JsonToken
import java.io.IOException

/** The generated client decides whether the fields match the declared HTTP response. */
internal fun healthFields(bytes: ByteArray): Map<String, Any?> {
    if (bytes.size > 16 * 1024) return emptyMap()
    return try {
        val text = bytes.decodeToString(throwOnInvalidSequence = true)
        if (!validLiterals(text)) return emptyMap()
        JsonReader(text.reader()).use { it.fields() }
    } catch (_: IOException) {
        emptyMap()
    } catch (_: IllegalStateException) {
        emptyMap()
    } catch (_: NumberFormatException) {
        emptyMap()
    }
}

private fun JsonReader.fields(): Map<String, Any?> {
    val fields = mutableMapOf<String, Any?>()
    beginObject()
    while (hasNext()) {
        val name = nextName()
        if (name in fields) return emptyMap()
        fields[name] = when (peek()) {
            JsonToken.STRING -> nextString()
            JsonToken.NUMBER -> nextString().toIntOrNull()
            JsonToken.BOOLEAN -> nextBoolean()
            else -> {
                skipValue()
                null
            }
        }
    }
    endObject()
    return if (peek() == JsonToken.END_DOCUMENT) fields else emptyMap()
}

private fun hexEscape(text: String, i: Int): Boolean {
    for (offset in 1..4) {
        val digit = text.getOrNull(i + offset) ?: return false
        if (digit !in '0'..'9' && digit !in 'a'..'f' && digit !in 'A'..'F') return false
    }
    return true
}

// Reject spellings that Android otherwise normalizes before the client can see them.
private fun validLiterals(text: String): Boolean {
    var quoted = false
    var escaped = false
    for ((i, c) in text.withIndex()) {
        when {
            escaped -> {
                if (c !in "\"\\/bfnrtu") return false
                if (c == 'u' && !hexEscape(text, i)) return false
                escaped = false
            }
            c == '"' -> quoted = !quoted
            quoted -> {
                if (c < ' ') return false
                escaped = c == '\\'
            }
            c == '.' -> {
                val next = text.getOrNull(i + 1) ?: return false
                if (next !in '0'..'9') return false
            }
            c in 'A'..'Z' -> {
                val previous = text.getOrNull(i - 1) ?: return false
                if (c != 'E' || previous !in '0'..'9') return false
            }
        }
    }
    return !quoted
}
