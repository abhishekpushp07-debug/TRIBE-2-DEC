package dev.tribe.app.kit

import dev.tribe.app.Address
import dev.tribe.app.Face
import dev.tribe.app.Open
import dev.tribe.app.PlayItem
import java.time.Instant
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okio.Buffer
import org.junit.rules.ExternalResource

/**
 * An edge on this machine: every package is the same small clip of four seconds (`resources/hls`), served only with the
 * signature that [episode] gives out. Change [answer] to break it.
 */
internal class Clip : ExternalResource() {
    private val edge = MockWebServer()

    /** Null: the file as it is. */
    var answer: (RecordedRequest) -> MockResponse? = { null }

    /** The paths that were asked for, in their order. */
    val asked = mutableListOf<String>()

    override fun before() {
        edge.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                synchronized(asked) { asked += request.requestUrl?.encodedPath.orEmpty() }
                return answer(request) ?: file(request)
            }
        }
        edge.start()
    }

    override fun after() = edge.shutdown()

    fun episode(drama: String, number: Int, until: Instant = Instant.MAX): PlayItem {
        val folder = "p/$drama/package$number/"
        val address = Address(edge.url("/$folder").toString(), SIGNATURE, until)
        val face = Face("The clip", lengthMs = LENGTH_MS)
        return PlayItem(drama, "$drama-$number", number, Open.Yes("${folder}master.m3u8", address), face)
    }

    private fun file(request: RecordedRequest): MockResponse {
        val url = checkNotNull(request.requestUrl)
        if (url.encodedQuery != SIGNATURE) return MockResponse().setResponseCode(403)
        val bytes = Clip::class.java.getResourceAsStream("/hls/" + url.pathSegments.last())?.use { it.readBytes() }
            ?: return MockResponse().setResponseCode(404)
        return MockResponse().setBody(Buffer().write(bytes))
    }

    companion object {
        const val LENGTH_MS = 4_000L
        private const val SIGNATURE = "signed=yes"
    }
}
