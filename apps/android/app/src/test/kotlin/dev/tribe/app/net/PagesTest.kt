package dev.tribe.app.net

import dev.tribe.app.Fault
import dev.tribe.app.PageState
import dev.tribe.app.kit.FakeHttp
import dev.tribe.app.kit.answer
import dev.tribe.app.kit.phone
import dev.tribe.contracts.Answer
import dev.tribe.contracts.Ask
import dev.tribe.contracts.Calls
import dev.tribe.contracts.TextForm
import dev.tribe.contracts.fields
import dev.tribe.contracts.must
import dev.tribe.contracts.readJson
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowLooper

@RunWith(RobolectricTestRunner::class)
class PagesTest {
    private val server = FakeHttp()
    private val graph = phone(server)

    private suspend fun call(calls: Calls): Answer<String> =
        calls.ask(Ask("GET", "/api/v1/public/word")) { readJson(it).fields().must("word", TextForm) }

    private fun ask() = runBlocking { graph.pages.ask(::call).toList() }

    private fun says(word: String, life: Int) = server.on {
        answer(200, """{"word":"$word"}""", "etag" to "\"$word\"", "cache-control" to "public, max-age=$life")
    }

    private fun value(heard: Heard<String>) = (heard as Heard.Value).value

    @Test
    fun withinItsLifeACopyAsksNobody() {
        says("one", life = 60)
        assertEquals(listOf("one"), ask().map(::value))
        assertEquals(listOf("one"), ask().map(::value))
        assertEquals(1, server.asked.size)
    }

    @Test
    fun anOldCopyShowsFirstAndTheServerOnlySaysTheSame() {
        says("one", life = 0)
        ask()
        server.on { asked -> answer(304, "").takeIf { asked.headers["If-None-Match"] == "\"one\"" } }
        val heard = ask()
        assertEquals(listOf("one", "one"), heard.map(::value))
        assertTrue("the first one tells its age", (heard.first() as Heard.Value).asOf != null)
        assertNull((heard.last() as Heard.Value).asOf)
    }

    @Test
    fun withoutANetworkTheCopyIsStillThereAndSaysWhy() {
        says("one", life = 0)
        ask()
        server.on { answer(503, """{"code":"DB_UNAVAILABLE"}""", "retry-after" to "7") }
        val heard = ask()
        assertEquals("one", value(heard.first()))
        assertEquals(Fault.Busy(7), (heard.last() as Heard.No).fault)
    }

    @Test
    fun anAnswerForOnePersonLeavesNoCopyInTheFolderOfAll() {
        for (rule in listOf("private, max-age=60", "no-store")) {
            server.on { answer(200, """{"word":"mine"}""", "etag" to "\"mine\"", "cache-control" to rule) }
            assertEquals(listOf("mine"), ask().map(::value))
            assertEquals("$rule: no copy is shown first", listOf("mine"), ask().map(::value))
        }
        val own = { runBlocking { graph.pages.askOwn(::call).toList() } }
        assertEquals(listOf("mine"), own().map(::value))
        assertEquals("his own folder shows its copy first", listOf("mine", "mine"), own().map(::value))
    }

    @Test
    fun whatIsGoneDoesNotComeBackFromTheCopy() {
        says("one", life = 0)
        ask()
        server.on { answer(404, """{"code":"NOT_FOUND"}""") }
        ask()
        assertTrue(ask().single() is Heard.No)
    }

    @Test
    fun aBusyServerIsAskedAgainByItselfAfterTheSecondsThatItNamed() {
        server.on { answer(503, """{"code":"DB_UNAVAILABLE"}""", "retry-after" to "40") }
        val page = PageLoad(graph.scope, { graph.pages.ask(::call) })
        ShadowLooper.idleMainLooper()
        assertEquals(Fault.Busy(40), (page.state.value as PageState.Failed).fault)
        says("one", life = 60)
        ShadowLooper.idleMainLooper(39, TimeUnit.SECONDS)
        assertEquals("not before its time", 1, server.asked.size)
        ShadowLooper.idleMainLooper(16, TimeUnit.SECONDS)
        assertEquals("one", (page.state.value as PageState.Ready).data)
    }
}
