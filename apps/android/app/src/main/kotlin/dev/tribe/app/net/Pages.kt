package dev.tribe.app.net

import dev.tribe.app.Fault
import dev.tribe.contracts.Answer
import dev.tribe.contracts.Calls
import dev.tribe.contracts.Guest
import dev.tribe.contracts.Reply
import dev.tribe.contracts.Request
import dev.tribe.contracts.Session
import dev.tribe.contracts.Transport
import java.time.Instant
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.withTimeoutOrNull

/** What came of asking for a page: a value with the time of its copy (null: said just now), or why there is none. */
internal sealed interface Heard<out T> {
    class Value<T>(val value: T, val asOf: Instant?) : Heard<T>

    class No(val fault: Fault) : Heard<Nothing>
}

/**
 * The pages of the app. Each answer stays on the phone with its name (ETag) and its life: within that life nobody asks
 * again, after it the server only says "the same" or sends the new one, and without a network the copy is still there.
 * Public answers lie in one folder for all, a viewer's own in a folder that goes with him.
 */
internal class Pages(
    private val server: Server,
    private val shared: SavedPages,
    private val own: suspend () -> SavedPages,
    private val session: Session,
    private val network: () -> Network,
) {
    /**
     * First the copy of this phone, if there is one, then what the server says, unless the copy still lives. The call is
     * one of the generated client: `pages.ask { Api(it).getHome("hi") }`.
     */
    fun <T> ask(call: suspend (Calls) -> Answer<T>): Flow<Heard<T>> = pages(call, Guest, { shared }) { !it.isPrivate() }

    /** The same for an answer that only this viewer gets: his lists, his inbox, his home. Its copy goes when he goes. */
    fun <T> askOwn(call: suspend (Calls) -> Answer<T>): Flow<Heard<T>> = pages(call, session, own) { true }

    /** Somebody signs out: his own pages, and the public ones too, because their addresses tell what he looked at. */
    suspend fun clear() {
        own().clear()
        shared.clear()
    }

    private fun <T> pages(
        call: suspend (Calls) -> Answer<T>,
        session: Session,
        folder: suspend () -> SavedPages,
        stays: (HttpReply) -> Boolean,
    ): Flow<Heard<T>> = flow {
        val saved = folder()
        val stored = Stored(saved)
        val copy = (call(Calls(stored, Guest, {})) as? Answer.Value)?.value
        val page = stored.found
        if (copy != null && page != null) {
            emit(Heard.Value(copy, page.asOf))
            if (page.until > server.clock.now()) return@flow
        }
        emit(fresh(call, Calls(Fresh(server, saved, stays), session, { delay(it) })))
    }

    private suspend fun <T> fresh(call: suspend (Calls) -> Answer<T>, calls: Calls): Heard<T> {
        // The client repeats a call for seven seconds; without any line that wait is for nothing.
        val line = network()
        if (line == Network.NONE || line == Network.LOGIN) return Heard.No(line.fault())
        return when (val answer = withTimeoutOrNull(PAGE_MS) { call(calls) }) {
            is Answer.Value -> Heard.Value(answer.value, null)
            is Answer.Problem -> Heard.No(answer.fault())
            is Answer.NoNetwork, null -> Heard.No(network().fault())
        }
    }

    private companion object {
        const val PAGE_MS = 10_000L
    }
}

/** Reads the copies of this phone, and never the network. */
private class Stored(private val saved: SavedPages) : Transport {
    var found: SavedPage? = null
        private set

    override suspend fun send(request: Request): Reply {
        val page = saved.read(request.path).also { found = it } ?: return Reply(404, ByteArray(0))
        return Reply(200, page.body)
    }
}

/** Asks the server, with the name of the copy that is here. Only an answer that [stays] is kept. */
private class Fresh(
    private val server: Server,
    private val saved: SavedPages,
    private val stays: (HttpReply) -> Boolean,
) : Transport {
    override suspend fun send(request: Request): Reply {
        val copy = saved.read(request.path)
        val named = copy?.tag?.let { request.headers + ("If-None-Match" to it) } ?: request.headers
        val reply = server.ask(Request(request.method, request.path, named, request.body))
        val same = reply.status == 304 && copy != null
        if (same || reply.status == 200) {
            val body = if (same) copy.body else reply.body
            if (stays(reply)) {
                saved.keep(request.path, SavedPage(reply["etag"] ?: copy?.tag, server.clock.now(), reply.life(), body))
            }
            return Reply(200, body)
        }
        // What is gone for everybody must not come back from the copy.
        if (reply.status == 404 || reply.status == 410) saved.drop(request.path)
        return Reply(reply.status, reply.body, reply["retry-after"])
    }
}

/** The server means one person or one moment with it: nothing for the folder that all viewers of this phone share. */
private fun HttpReply.isPrivate(): Boolean = this["cache-control"].orEmpty().let { "no-store" in it || "private" in it }

private fun HttpReply.life(): Long {
    val rules = this["cache-control"].orEmpty()
    val most = rules.split(",").firstOrNull { it.trim().startsWith("max-age=") } ?: return 0
    val seconds = most.substringAfter("=").trim().toLongOrNull() ?: return 0
    return if ("no-store" in rules) 0 else (seconds - (this["age"]?.toLongOrNull() ?: 0)).coerceAtLeast(0)
}
