package dev.tribe.app.kit

import dev.tribe.app.net.Http
import dev.tribe.app.net.HttpReply
import dev.tribe.app.net.HttpRequest
import java.io.IOException

/** A server that says what the test wrote down. Whatever it was not told about has no answer, like a phone offline. */
internal class FakeHttp : Http {
    val asked = mutableListOf<HttpRequest>()
    private val rules = mutableListOf<(HttpRequest) -> HttpReply?>()

    /** The newest rule is asked first; null means "not mine". */
    fun on(rule: (HttpRequest) -> HttpReply?) {
        rules.add(0, rule)
    }

    override suspend fun send(request: HttpRequest): HttpReply {
        synchronized(asked) { asked += request }
        return rules.firstNotNullOfOrNull { it(request) } ?: throw IOException("nobody answers")
    }
}
