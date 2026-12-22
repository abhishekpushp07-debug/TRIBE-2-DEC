package dev.tribe.contracts

import java.io.IOException
import java.net.ConnectException
import java.net.NoRouteToHostException
import java.net.URLEncoder
import java.net.UnknownHostException

/** Who is signed in on this phone. */
interface Session {
    /** The access token of now, or null for a guest; throws an [IOException] when it needs the network and has none. */
    suspend fun token(): String?

    /**
     * The server calls [old] too old. Answers a newer one, or null when this phone has to sign in again; throws an
     * [IOException] without a network. Several calls can ask at once: when the token of now is no longer [old],
     * somebody has renewed it already.
     */
    suspend fun renew(old: String): String?
}

object Guest : Session {
    override suspend fun token(): String? = null

    override suspend fun renew(old: String): String? = null
}

/** Whether the contract names the session for a call. A public answer never learns who asks. */
internal enum class Signed { NEVER, IF_POSSIBLE, ALWAYS }

/** One call of the contract. A field, header or query without a value is left out. */
internal class Ask(
    private val method: String,
    private val path: String,
    val signed: Signed = Signed.NEVER,
    private val query: List<Pair<String, String?>> = emptyList(),
    private val headers: List<Pair<String, String?>> = emptyList(),
    private val body: Json? = null,
    /** Instead of [body]: a file, which goes as its own bytes. */
    private val file: ByteArray? = null,
    private val accept: String = "application/json",
) {
    val writes: Boolean = method != "GET"

    /** Doing it twice is the same as doing it once: by its method, by its retry key, or by the revision it changes. */
    val repeatable: Boolean = method in setOf("GET", "PUT", "DELETE") ||
        headers.any { (name, value) -> value != null && (name == "Idempotency-Key" || name == "If-Match") }

    fun request(token: String?): Request {
        val sent = LinkedHashMap<String, String>()
        sent["Accept"] = accept
        if (token != null) sent["Authorization"] = "Bearer $token"
        if (body != null) sent["Content-Type"] = "application/json"
        if (file != null) sent["Content-Type"] = "application/octet-stream"
        for ((name, value) in headers) if (value != null) sent[name] = value
        val asked = query.mapNotNull { (name, value) -> value?.let { "$name=${part(it)}" } }
        val whole = if (asked.isEmpty()) path else asked.joinToString("&", "$path?")
        return Request(method, whole, sent, file ?: body?.encoded()?.encodeToByteArray())
    }
}

/** A value inside an address, in the path or in the query. */
internal fun part(value: String): String = URLEncoder.encode(value, "UTF-8").replace("+", "%20")

internal fun <T> json(form: Form<T>): (ByteArray) -> T = { form.read(readJson(it)) }

internal val nothing: (ByteArray) -> Unit = {}

internal val bytes: (ByteArray) -> ByteArray = { it }

/** Sends each call, sends it again when that is safe, and reads what came back. */
class Calls(
    private val transport: Transport,
    private val session: Session,
    /** Waits without holding a thread: in the app `{ delay(it) }`. */
    private val pause: suspend (millis: Long) -> Unit,
    private val waits: Waits = Waits(),
) {
    internal suspend fun <T> ask(ask: Ask, read: (ByteArray) -> T): Answer<T> {
        var token = try {
            if (ask.signed == Signed.NEVER) null else session.token()
        } catch (_: IOException) {
            return Answer.NoNetwork(mayBeDone = false)
        }
        var renewed = false
        var repeats = 0
        var mayBeDone = false
        while (true) {
            val tried = attempt(ask.request(token))
            if (!renewed && token != null && tried.asksToRenew) {
                renewed = true
                token = try {
                    session.renew(token)
                } catch (_: IOException) {
                    return Answer.NoNetwork(mayBeDone)
                }
                if (token != null) continue
            }
            val wait = if (tried.mayRepeat(ask)) waits.millis(repeats, tried.retryAfter) else null
            if (wait == null) return tried.answer(ask, mayBeDone, read)
            mayBeDone = mayBeDone || tried.mayBeDone(ask)
            pause(wait)
            repeats++
        }
    }

    private suspend fun attempt(request: Request): Tried = try {
        Tried(transport.send(request), left = true)
    } catch (e: IOException) {
        Tried(null, left = !(e is ConnectException || e is UnknownHostException || e is NoRouteToHostException))
    }
}

/** One try: the reply, or none. [left] is false when the call surely never left the phone. */
private class Tried(private val reply: Reply?, private val left: Boolean) {
    /** The server, or something in front of it, gave up on the call: nobody knows whether it was done. */
    private val lost = if (reply == null) left else reply.status in 502..504

    val retryAfter: Long? = reply?.retryAfter?.trim()?.toLongOrNull()?.takeIf { it >= 0 }

    val asksToRenew: Boolean
        get() = reply?.status == 401 && said(reply).let { it["code"] == EXPIRED && "reason" !in it }

    fun mayRepeat(ask: Ask): Boolean = when {
        lost -> ask.repeatable
        else -> reply == null || reply.status == 429
    }

    fun mayBeDone(ask: Ask): Boolean = lost && ask.writes

    fun <T> answer(ask: Ask, before: Boolean, read: (ByteArray) -> T): Answer<T> {
        if (reply == null) return Answer.NoNetwork(before || mayBeDone(ask))
        if (reply.status !in 200..299) return Answer.Problem(reply.status, said(reply), retryAfter, before)
        return try {
            Answer.Value(read(reply.body))
        } catch (_: Unreadable) {
            Answer.Problem(reply.status, emptyMap())
        }
    }
}

private val EXPIRED = Json.Text("SESSION_EXPIRED")

/** What a refusal says; nothing when a proxy wrote it and not our server. */
private fun said(reply: Reply): Map<String, Json> = try {
    readJson(reply.body).fields()
} catch (_: Unreadable) {
    emptyMap()
}
