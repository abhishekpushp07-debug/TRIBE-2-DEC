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
}
