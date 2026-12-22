package dev.tribe.app.net

import dev.tribe.app.kit.FakeHttp
import dev.tribe.app.kit.MemoryVault
import dev.tribe.app.kit.answer
import dev.tribe.app.kit.path
import dev.tribe.app.kit.phone
import dev.tribe.app.watch.Place
import dev.tribe.contracts.Answer
import dev.tribe.contracts.Ask
import dev.tribe.contracts.Calls
import dev.tribe.contracts.Signed
import dev.tribe.contracts.SignUpAnswerForm
import dev.tribe.contracts.nothing
import dev.tribe.contracts.readJson
import java.io.File
import java.io.IOException
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

private const val RENEW = "api/v1/auth/refresh"
private const val LATER = "2099-01-01T00:00:00Z"

@RunWith(RobolectricTestRunner::class)
class PhoneSessionTest {
    private val server = FakeHttp()
    private val vault = MemoryVault(Login("a1", "long", "number"))
    private val graph = phone(server, vault = vault)
    private val session = graph.session
    private var good = "short-1"

    private fun token(asked: HttpRequest) = asked.headers["Authorization"]?.removePrefix("Bearer ")

    /** A server that takes only the token that it gave out last. */
    private fun serve() {
        server.on { asked ->
            when {
                asked.path == RENEW -> answer(200, """{"accessToken":"$good","accessExpiresAt":"2099-01-01T00:00:00Z"}""")
                token(asked) == good -> answer(204, "")
                else -> answer(401, """{"code":"SESSION_EXPIRED"}""")
            }
        }
    }

    private suspend fun mine(calls: Calls) = calls.ask(Ask("GET", "/api/v1/me/word", Signed.ALWAYS), nothing)

    @Test
    fun tenCallsWithAnOldTokenCauseOneRenewal() = runBlocking {
        serve()
        val calls = graph.server.calls(session)
        assertTrue(mine(calls) is Answer.Value)
        good = "short-2"
        server.asked.clear()
        val answers = List(10) { async { mine(calls) } }.awaitAll()
        assertTrue(answers.all { it is Answer.Value })
        assertEquals(1, server.asked.count { it.path == RENEW })
    }

    @Test
    fun aRefusedRenewalMakesTheGuestAgainAndDeletesWhatThePersonDid() = runBlocking {
        serve()
        session.open()
        graph.viewers.now().places.keep(Place("d1", "e1", 1, 5_000, null, finished = false))
        val file = File(graph.app.noBackupFilesDir, "viewer-a1.db")
        assertTrue(file.exists())
        server.on { answer(401, """{"code":"SESSION_EXPIRED"}""") }
        mine(graph.server.calls(session))
        assertEquals(Who.Guest, session.who.value)
        assertNull(vault.kept)
        assertFalse(file.exists())
        assertNull(graph.viewers.now().places.of("e1"))
    }

    @Test
    fun aServerThatDoesNotAnswerSignsNobodyOut() = runBlocking {
        session.open()
        server.on { throw IOException() }
        mine(Calls(graph.server, session, {}))
        assertEquals(Who.Person("a1"), session.who.value)
        assertEquals("long", vault.kept?.token)
    }

    private fun signedIn(account: String) = SignUpAnswerForm.read(
        readJson(
            """{"accountId":"$account","sessionToken":"s","expiresAt":"$LATER","accessToken":"t","accessExpiresAt":"$LATER"}"""
                .encodeToByteArray(),
        ),
    )

    @Test
    fun aSharedPhoneKeepsNothingForTheNextStart() = runBlocking {
        vault.kept = null
        session.signedIn(signedIn("b2"), "number", shared = true)
        assertEquals(Who.Person("b2"), session.who.value)
        assertNull(vault.kept)
    }

    @Test
    fun anotherPersonFindsNothingOfTheOneBefore() = runBlocking {
        session.open()
        graph.viewers.now().places.keep(Place("d1", "e1", 1, 5_000, null, finished = false))
        session.signedIn(signedIn("b2"), "number")
        assertNull(graph.viewers.now().places.of("e1"))
        assertFalse(File(graph.app.noBackupFilesDir, "viewer-a1.db").exists())
        assertEquals("b2", vault.kept?.account)
    }
}
