package dev.tribe.app.net

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URI
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.asExecutor
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull

/**
 * One exchange with a server. The answer is whole, or it is an [IOException] within the request's time: there is no half
 * answer, and nothing here repeats or waits. Safe from any thread; the work runs away from the main one.
 */
internal fun interface Http {
    suspend fun send(request: HttpRequest): HttpReply
}

internal class HttpRequest(
    val address: String,
    val method: String = "GET",
    val headers: Map<String, String> = emptyMap(),
    val body: ByteArray? = null,
    val limitMs: Long = LIMIT_MS,
) {
    // An address can hold a signature, a header a token.
    override fun toString(): String = "HttpRequest($method)"
}

internal class HttpReply(val status: Int, val body: ByteArray, private val headers: Map<String, String> = emptyMap()) {
    /** A header by its name in small letters. */
    operator fun get(name: String): String? = headers[name]
}

private const val LIMIT_MS = 20_000L
private const val CONNECT_MS = 10_000
private const val MOST_BYTES = 8 * 1024 * 1024

/**
 * The phone's own stack. The time limits of Android do not cover the wait for the head of an answer, so each call has a
 * deadline of its own, and closing the connection is what ends it.
 */
internal class PhoneHttp : Http {
    private val threads = Dispatchers.IO.limitedParallelism(8).asExecutor()

    override suspend fun send(request: HttpRequest): HttpReply =
        withTimeoutOrNull(request.limitMs) { exchange(request) } ?: throw SocketTimeoutException()

    private suspend fun exchange(request: HttpRequest): HttpReply = suspendCancellableCoroutine { waiting ->
        threads.execute {
            if (!waiting.isActive) return@execute
            try {
                val connection = URI(request.address).toURL().openConnection() as HttpURLConnection
                // Never behind the calls that hang: those may hold every one of their threads.
                waiting.invokeOnCancellation { Dispatchers.IO.asExecutor().execute(connection::disconnect) }
                try {
                    waiting.resume(connection.exchange(request))
                } finally {
                    connection.disconnect()
                }
            } catch (e: IOException) {
                waiting.resumeWithException(e)
            } catch (e: RuntimeException) {
                // Some phones' stacks throw these for a broken line or a refused right.
                waiting.resumeWithException(IOException(e))
            }
        }
    }
}

private fun HttpURLConnection.exchange(request: HttpRequest): HttpReply {
    requestMethod = request.method
    connectTimeout = CONNECT_MS
    readTimeout = request.limitMs.toInt()
    // A redirect would carry the session to another place and turn a write into a read.
    instanceFollowRedirects = false
    useCaches = false
    request.headers.forEach(::setRequestProperty)
    request.body?.let { body ->
        doOutput = true
        setFixedLengthStreamingMode(body.size)
        outputStream.use { it.write(body) }
    }
    val status = responseCode
    val stream = if (status < 400) inputStream else errorStream
    val heard = headerFields.entries.mapNotNull { (name, values) -> name?.let { it.lowercase() to values.first() } }
    val body = stream?.use(::whole) ?: ByteArray(0)
    val promised = getHeaderField("Content-Length")?.toLongOrNull()
    // Not every phone's stack notices that the line broke in the middle.
    if (status in 200..299 && promised != null && body.size < promised) throw IOException("the answer broke off")
    return HttpReply(status, body, heard.toMap())
}

private fun whole(stream: InputStream): ByteArray {
    val all = ByteArrayOutputStream()
    val some = ByteArray(16 * 1024)
    while (true) {
        val read = stream.read(some)
        if (read < 0) return all.toByteArray()
        all.write(some, 0, read)
        if (all.size() > MOST_BYTES) throw IOException("the answer is too long")
    }
}
