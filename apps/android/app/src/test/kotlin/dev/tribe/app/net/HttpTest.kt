package dev.tribe.app.net

import java.io.IOException
import java.net.SocketTimeoutException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** The phone's own stack against a real server on this machine. */
class HttpTest {
    @get:Rule val server = MockWebServer()
    private val http = PhoneHttp()

    private fun send(limitMs: Long = 5_000, method: String = "GET", body: String? = null) = runBlocking {
        val headers = mapOf("X-One" to "1")
        http.send(HttpRequest(server.url("/a?b=c").toString(), method, headers, body?.encodeToByteArray(), limitMs))
    }

    @Test
    fun anAnswerComesWholeWithItsHeadersInSmallLetters() {
        server.enqueue(MockResponse().setBody("hello").addHeader("ETag", "\"1\""))
        val reply = send(method = "PUT", body = "{}")
        assertEquals("200 hello \"1\"", "${reply.status} ${reply.body.decodeToString()} ${reply["etag"]}")
        val asked = server.takeRequest()
        assertEquals("PUT /a?b=c HTTP/1.1 {} 1", "${asked.requestLine} ${asked.body.readUtf8()} ${asked.getHeader("X-One")}")
    }

    @Test
    fun aRefusalIsAnAnswerToo() {
        server.enqueue(MockResponse().setResponseCode(404).setBody("no"))
        val reply = send()
        assertEquals("404 no", "${reply.status} ${reply.body.decodeToString()}")
    }

    @Test
    fun aRedirectIsNotFollowedSoNoSessionGoesToAnotherPlace() {
        server.enqueue(MockResponse().setResponseCode(302).addHeader("Location", server.url("/elsewhere")))
        assertEquals(302, send().status)
        assertEquals(1, server.requestCount)
    }

    @Test
    fun aServerThatNeverAnswersEndsAtTheDeadline() {
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.NO_RESPONSE))
        val began = System.nanoTime()
        assertThrows(SocketTimeoutException::class.java) { send(limitMs = 300) }
        assertTrue(TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - began) < 3_000)
    }

    @Test
    fun aLineThatBreaksIsAnIOExceptionAndNeverHalfAnAnswer() {
        server.enqueue(MockResponse().setBody("x".repeat(100_000)).setSocketPolicy(SocketPolicy.DISCONNECT_DURING_RESPONSE_BODY))
        assertThrows(IOException::class.java) { send() }
    }
}
