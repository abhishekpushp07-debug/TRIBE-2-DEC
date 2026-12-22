package dev.tribe.app.shell

import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import javax.crypto.KeyGenerator
import kotlin.coroutines.CoroutineContext
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class QueryAgeTest {
    @get:Rule val folder = TemporaryFolder()
    private val key = KeyGenerator.getInstance("AES").generateKey()
    private val target = Landing.LIBRARY
    private var now = 100L
    private var onKey: () -> Unit = {}
    private val files by lazy {
        QueryFiles(folder.root) {
            onKey()
            key
        }
    }
    private val user by lazy { SessionRoutes(files) { now } }
    private val queries get() = user.queries

    private suspend fun prepare(): SessionRoutes.Session {
        user.signIn("one", personal = true)
        val tag = checkNotNull(user.session)
        val ticket = checkNotNull(queries.begin(tag, target))
        assertTrue(queries.publish(ticket, ScreenState.Ready("view"), "summary", "public, max-age=1") {})
        return tag
    }

    /** The IO dispatcher has finished. Hold the continuation until the caller can run it. */
    private suspend fun delayedRead(tag: SessionRoutes.Session, beforeDelivery: () -> Unit) = coroutineScope {
        val queue = LinkedBlockingQueue<Runnable>()
        val caller = object : CoroutineDispatcher() {
            override fun dispatch(context: CoroutineContext, block: Runnable) {
                queue.add(block)
            }
        }
        val reading = async(caller, start = CoroutineStart.UNDISPATCHED) { queries.read(tag, target) }
        val delivery = checkNotNull(queue.poll(5, TimeUnit.SECONDS))
        beforeDelivery()
        delivery.run()
        reading.await()
    }

    @Test
    fun expiryWhileOpeningTheKeyDropsTheFile() = runBlocking {
        val tag = prepare()
        onKey = { now = 1_100L }
        assertNull(queries.read(tag, target))
        assertTrue("Expired summary left on disk", folder.root.listFiles().orEmpty().isEmpty())
    }

    @Test
    fun expiryWhileReturningToTheCallerDropsTheResult() = runBlocking {
        val tag = prepare()
        assertNull(delayedRead(tag) { now = 1_100L })
        assertNull(queries.read(tag, target))
        assertTrue("Expired summary left on disk", folder.root.listFiles().orEmpty().isEmpty())
    }

    @Test
    fun lastFreshMillisecondIsUsable() = runBlocking {
        val tag = prepare()
        onKey = { now = 1_099L }
        assertEquals("summary", delayedRead(tag) {})
    }

    @Test
    fun newRequestWithDenialSuppressesSuspendedSummary() = runBlocking {
        val tag = prepare()
        lateinit var denial: QueryCache.Ticket
        assertNull(delayedRead(tag) { denial = checkNotNull(queries.begin(tag, target)) })
        assertTrue(queries.publish(denial, ScreenState.AccessChanged) {})
        assertNull(queries.read(tag, target))
    }

    @Test
    fun requestTimeConsumesTheLifetime() = runBlocking {
        val tag = prepare()
        val ticket = checkNotNull(queries.begin(tag, target))
        now = 1_099L
        assertTrue(queries.publish(ticket, ScreenState.Ready("view"), "new", "public, max-age=1") {})
        assertEquals("new", queries.read(tag, target))
        now++
        assertNull(queries.read(tag, target))
    }

    @Test
    fun exhaustedRequestEvictsWithoutSuppressingLiveContent() = runBlocking {
        val tag = prepare()
        val ticket = checkNotNull(queries.begin(tag, target))
        val live = ScreenState.Ready("current")
        now += 1_000
        var rendered = false
        assertTrue(queries.publish(ticket, live, "new", "public, max-age=1") { rendered = it === live })
        assertTrue(rendered)
        assertTrue("Exhausted request persisted", folder.root.listFiles().orEmpty().isEmpty())
    }

    @Test
    fun aReversedClockCannotRefreshTheRecord() = runBlocking {
        val tag = prepare()
        val ticket = checkNotNull(queries.begin(tag, target))
        now--
        assertTrue(queries.publish(ticket, ScreenState.Ready("view"), "new", "public, max-age=1") {})
        assertNull(queries.read(tag, target))
    }

    @Test
    fun anUnrepresentableDeadlineLeavesNoRecord() = runBlocking {
        val tag = prepare()
        now = Long.MAX_VALUE - 999L
        val ticket = checkNotNull(queries.begin(tag, target))
        assertTrue(queries.publish(ticket, ScreenState.Ready("view"), "new", "public, max-age=1") {})
        assertTrue("Overflow stored", folder.root.listFiles().orEmpty().isEmpty())
    }

    @Test
    fun malformedWhitespaceCannotAuthorizeStorage() = runBlocking {
        val tag = prepare()
        val policies = listOf("public,\nmax-age=1", "public, max-age=1\r", "\u00a0public,max-age=1", "publİc,max-age=1")
        for (policy in policies) {
            val ticket = checkNotNull(queries.begin(tag, target))
            assertTrue(queries.publish(ticket, ScreenState.Ready("view"), "new", policy) {})
            assertNull("Invalid public policy", queries.read(tag, target))
        }
    }

    @Test
    fun upstreamAndRequestAgeBothCount() = runBlocking {
        val tag = prepare()
        val ticket = checkNotNull(queries.begin(tag, target))
        now += 250
        val live = ScreenState.Ready("live")
        assertTrue(queries.publish(ticket, live, "new", " PUBLIC,\tMax-Age=60 ", listOf("\t0059 ")) {})
        now += 749
        assertEquals("new", queries.read(tag, target))
        now++
        assertNull(queries.read(tag, target))
        val fresh = checkNotNull(queries.begin(tag, target))
        assertTrue(queries.publish(fresh, live, "zero", "public,max-age=1", listOf("0")) {})
        assertEquals("zero", queries.read(tag, target))
    }

    @Test
    fun invalidAgeOrPolicyClearsThePreviousFile() = runBlocking {
        val tag = prepare()
        val live = ScreenState.Ready("current")
        val values = listOf("", " ", "1", "2", "-1", "+0", "0.0", "٠", "०", "0, 0", "0\n", "4294967296")
        for (ages in values.map { listOf(it) } + listOf(listOf("0", "0"))) {
            val prior = checkNotNull(queries.begin(tag, target))
            assertTrue(queries.publish(prior, live, "old", "public,max-age=1") {})
            assertEquals("old", queries.read(tag, target))
            val next = checkNotNull(queries.begin(tag, target))
            var rendered = false
            assertTrue(queries.publish(next, live, "new", "public,max-age=1", ages) { rendered = true })
            assertTrue(rendered)
            assertTrue("Invalid age persisted", folder.root.listFiles().orEmpty().isEmpty())
        }
    }

    @Test
    fun ageCannotOverridePrivacyOrAnAccountChange() = runBlocking {
        val tag = prepare()
        val fresh = "public, max-age=60"
        val live = ScreenState.Ready("view")
        val zero = listOf("0")
        val hidden = checkNotNull(queries.begin(tag, target))
        assertTrue(queries.publish(hidden, live, "private", "no-store", zero) {})
        assertNull(queries.read(tag, target))
        val old = checkNotNull(queries.begin(tag, target))
        user.signIn("two", personal = true)
        val current = checkNotNull(user.session)
        val ticket = checkNotNull(queries.begin(current, target))
        assertTrue(queries.publish(ticket, live, "two", fresh, zero) {})
        assertTrue(!queries.publish(old, live, "one", fresh, zero) { error("late render") })
        assertEquals("two", queries.read(current, target))
    }
}
