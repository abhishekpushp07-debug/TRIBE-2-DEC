package dev.tribe.contracts

import java.io.File
import java.io.IOException
import java.net.ConnectException
import java.util.Base64
import kotlin.coroutines.Continuation
import kotlin.coroutines.EmptyCoroutineContext
import kotlin.coroutines.startCoroutine

/** Runs a call to its end. The transports and waits of these tests never leave the thread. */
internal fun <T> now(call: suspend () -> T): T {
    var outcome: Result<T>? = null
    call.startCoroutine(Continuation(EmptyCoroutineContext) { outcome = it })
    return checkNotNull(outcome) { "the call did not end" }.getOrThrow()
}

/** What an app sees of an answer, written back as JSON. */
internal fun <T> Answer<T>.seen(form: Form<T>): Json = when (this) {
    is Answer.Value -> fieldsOf("value" to form.write(value))
    is Answer.NoNetwork -> fieldsOf("mayBeDone" to Json.Flag(mayBeDone))
    is Answer.Problem -> fieldsOf(
        "problem" to json(),
        "status" to WholeForm.write(status.toLong()),
        "code" to Json.Text(code.name),
        "reason" to reason?.let(Json::Text),
        "issues" to ListForm(TextForm).write(issues.map { "${it.path} ${it.code}" }),
        "extra" to Json.Fields(extra),
        "retryAfter" to retryAfterSeconds?.let(WholeForm::write),
        "repeated" to Json.Flag(repeated),
        "print" to Json.Text(toString()),
    )
}

/** A file: one that is sent holds a JSON text, so that the script below reads it back; of one that came only its size is told. */
internal object SizeForm : Form<ByteArray> {
    override fun read(json: Json): ByteArray = json.encoded().encodeToByteArray()

    override fun write(value: ByteArray): Json = WholeForm.write(value.size.toLong())
}

internal object NothingForm : Form<Unit> {
    override fun read(json: Json) = Unit

    override fun write(value: Unit): Json = Json.Null
}

/** Gives the replies of one case in their order and keeps what was sent. */
private class Script(private val replies: Iterator<Json>, private val noToken: Boolean) : Transport, Session {
    val sent = mutableListOf<Json>()
    private var tokens = 1

    override suspend fun send(request: Request): Reply {
        sent += fieldsOf(
            "method" to Json.Text(request.method),
            "path" to Json.Text(request.path),
            "headers" to MapForm(TextForm).write(request.headers.mapKeys { it.key.lowercase() }),
            "body" to request.body?.let(::readJson),
        )
        val reply = replies.next().fields()
        when (reply.may("cut", TextForm)) {
            null -> Unit
            "unreachable" -> throw ConnectException("no route")
            else -> throw IOException("the line was cut")
        }
        return Reply(
            reply.must("status", WholeForm).toInt(),
            Base64.getDecoder().decode(reply.must("body", TextForm)),
            reply.may("retryAfter", TextForm),
        )
    }

    override suspend fun token(): String =
        if (noToken) throw IOException("no network to ask for the first token") else "token-$tokens"

    override suspend fun renew(old: String): String? = when (old) {
        "token-1" -> "token-${++tokens}"
        else -> null
    }
}

/** One case: the call, its body, the replies, and what chance gives. */
private fun play(case: Map<String, Json>): Json {
    val replies = (case.getValue("replies") as Json.Items).values.iterator()
    val script = Script(replies, noToken = case.may("noToken", FlagForm) == true)
    val waits = mutableListOf<Long>()
    val calls = Calls(script, script, { waits += it }, Waits { case.may("chance", NumberForm) ?: 0.0 })
    val call = EVERY.getValue(case.must("call", TextForm))
    val answer = now { call(Api(calls), case["body"] ?: Json.Null) }
    return fieldsOf(
        "answer" to answer,
        "sent" to Json.Items(script.sent),
        "waits" to ListForm(WholeForm).write(waits),
    )
}

/** Plays each line of the file named first and writes what came of it to the file named second. */
fun main(files: Array<String>) {
    val (cases, results) = files.map(::File)
    results.bufferedWriter().use { out ->
        cases.forEachLine { line ->
            out.appendLine(play(readJson(line.encodeToByteArray()).fields()).encoded())
        }
    }
}
