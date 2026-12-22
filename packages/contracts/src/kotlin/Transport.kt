package dev.tribe.contracts

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI

/** One HTTP exchange. A test plugs in its own; an app may too. */
fun interface Transport {
    /** Throws an [IOException] when no whole answer came. */
    suspend fun send(request: Request): Reply
}

class Request(
    val method: String,
    /** Begins with a slash and holds the query. */
    val path: String,
    val headers: Map<String, String>,
    val body: ByteArray?,
)

class Reply(
    val status: Int,
    val body: ByteArray,
    /** The Retry-After header as it came. */
    val retryAfter: String? = null,
)

/**
 * Calls the server at [base] with what the platform has. The calls block, so [away] moves them off the main thread:
 * in the app `UrlTransport(base) { withContext(Dispatchers.IO) { it() } }`. Outside Android this class sends no PATCH.
 */
class UrlTransport(
    private val base: String,
    private val away: suspend (call: () -> Reply) -> Reply,
) : Transport {
    override suspend fun send(request: Request): Reply = away {
        val connection = URI(base + request.path).toURL().openConnection() as HttpURLConnection
        try {
            connection.exchange(request)
        } finally {
            connection.disconnect()
        }
    }
}

private const val CONNECT_MS = 10_000
private const val READ_MS = 20_000

private fun HttpURLConnection.exchange(request: Request): Reply {
    requestMethod = request.method
    connectTimeout = CONNECT_MS
    readTimeout = READ_MS
    // A redirect would carry the session to another place, and would turn a write into a read.
    instanceFollowRedirects = false
    request.headers.forEach(::setRequestProperty)
    request.body?.let { body ->
        doOutput = true
        setFixedLengthStreamingMode(body.size)
        outputStream.use { it.write(body) }
    }
    val status = responseCode
    val stream = if (status < 400) inputStream else errorStream
    return Reply(status, stream?.use { it.readBytes() } ?: ByteArray(0), getHeaderField("Retry-After"))
}
