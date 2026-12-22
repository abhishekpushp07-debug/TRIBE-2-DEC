package dev.tribe.app.kit

import dev.tribe.app.net.Http
import dev.tribe.app.net.HttpReply
import dev.tribe.app.net.HttpRequest
import dev.tribe.contracts.Json
import dev.tribe.contracts.TextForm
import dev.tribe.contracts.WholeForm
import dev.tribe.contracts.encoded
import dev.tribe.contracts.fields
import dev.tribe.contracts.may
import dev.tribe.contracts.must
import dev.tribe.contracts.readJson
import java.io.IOException

/**
 * A server that says what the test wrote down. Whatever it was not told about has no answer, like a phone without a
 * network. An answer is a file `resources/answers/<operation>.json`; `server.answers("getPublicDrama")` puts it in place.
 */
internal class FakeHttp : Http {
    /** Every question, in its order. */
    val asked = mutableListOf<HttpRequest>()
    private val rules = mutableListOf<(HttpRequest) -> HttpReply?>()

    /** The newest rule is asked first; null means "not mine". */
    fun on(rule: (HttpRequest) -> HttpReply?) {
        rules.add(0, rule)
    }

    /** From now on these operations are answered as their files say, for every id in the address. */
    fun answers(vararg operations: String) = operations.map(::Written).forEach { written -> on(written::reply) }

    /** Nobody answers any more. */
    fun goOffline() = on { throw IOException("nobody answers") }

    override suspend fun send(request: HttpRequest): HttpReply {
        synchronized(asked) { asked += request }
        return rules.firstNotNullOfOrNull { it(request) } ?: throw IOException("nobody answers")
    }
}

/** The path of a question without its host and its query. */
internal val HttpRequest.path: String get() = address.substringAfter("://").substringAfter("/", "").substringBefore('?')

/** An answer as JSON text, for a rule that a test writes itself. */
internal fun answer(status: Int, body: String, vararg headers: Pair<String, String>) =
    HttpReply(status, body.encodeToByteArray(), mapOf(*headers))

/** `{"method", "path": "/api/v1/public/dramas/{id}", "status", "headers", "body"}` */
private class Written(operation: String) {
    private val file = readJson(
        checkNotNull(Written::class.java.getResourceAsStream("/answers/$operation.json")) { "no answer for $operation" }
            .use { it.readBytes() },
    ).fields()
    private val method = file.must("method", TextForm)
    private val path = file.must("path", TextForm).trim('/').split("/")
    private val headers = file["headers"]?.fields().orEmpty().mapValues { TextForm.read(it.value) }

    fun reply(request: HttpRequest): HttpReply? {
        val parts = request.path.split("/")
        val mine = request.method == method && parts.size == path.size &&
            path.zip(parts).all { (named, given) -> named.startsWith("{") || named == given }
        if (!mine) return null
        val body = file["body"]?.takeUnless { it == Json.Null }?.encoded().orEmpty()
        return HttpReply((file.may("status", WholeForm) ?: 200).toInt(), body.encodeToByteArray(), headers)
    }
}
