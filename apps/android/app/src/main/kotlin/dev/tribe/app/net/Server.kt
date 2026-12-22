package dev.tribe.app.net

import dev.tribe.contracts.Calls
import dev.tribe.contracts.Guest
import dev.tribe.contracts.Reply
import dev.tribe.contracts.Request
import dev.tribe.contracts.Session
import dev.tribe.contracts.Transport
import kotlinx.coroutines.delay

/** Our server at [host], for the generated client. Every answer also tells the [clock] what time it is there. */
internal class Server(private val http: Http, private val host: String, val clock: ServerClock) : Transport {
    /** One call with everything that came back, its headers included. */
    suspend fun ask(request: Request): HttpReply =
        http.send(HttpRequest(host + request.path, request.method, request.headers, request.body)).also(clock::hear)

    override suspend fun send(request: Request): Reply =
        ask(request).let { Reply(it.status, it.body, it["retry-after"]) }

    /** The calls of [session]; `Api(server.calls(session))` has one function for each operation of the contract. */
    fun calls(session: Session = Guest): Calls = Calls(this, session, { delay(it) })
}
