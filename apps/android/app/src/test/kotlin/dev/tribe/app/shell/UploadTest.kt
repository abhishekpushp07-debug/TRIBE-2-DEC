package dev.tribe.app.shell

import java.util.UUID
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UploadTest {
    private val phone = SessionRoutes { 0L }
    private val id = UUID.randomUUID()
    private val drafts = phone.drafts
    private val uploads = phone.uploads

    private suspend fun queue(): SessionRoutes.Session {
        phone.signIn("one")
        val a = checkNotNull(phone.session)
        drafts.save(a, id, "first", "v1", enqueue = true)
        return a
    }

    @Test
    fun offlineAndLostRepliesKeepOneStableIntentUntilSuccess() = runBlocking {
        val a = queue()
        val first = drafts.pending(a).single()
        val attempts = mutableListOf<UUID?>()
        val offline = uploads.resumeOne(a, { false }, { error("No offline lookup") }) {
            error("No offline send")
        }
        assertEquals(Upload.WAITING, offline)
        assertEquals(Upload.WAITING, uploads.resumeOne(a, { true }, { true }) {
            attempts += it.operation
            null
        })
        assertEquals(Upload.SENT, uploads.resumeOne(a, { true }, { true }) {
            assertEquals("v1", it.ifMatch)
            attempts += it.operation
            "v2"
        })
        assertEquals(listOf(first.operation, first.operation), attempts)
        assertEquals("v2", drafts.get(a, id)?.ifMatch)
        assertTrue(drafts.pending(a).isEmpty())
        assertEquals(Upload.IDLE, uploads.resumeOne(a, { true }, { true }) { error("Duplicate") })
    }

    @Test
    fun denialRetainsTheDraftButStopsAutomaticReplay() = runBlocking {
        val a = queue()
        assertEquals(Upload.DENIED, uploads.resumeOne(a, { true }, { false }) { error("Denied") })
        assertEquals("first", drafts.get(a, id)?.body)
        assertTrue(drafts.pending(a).isEmpty())
        assertEquals(Upload.IDLE, uploads.resumeOne(a, { true }, { true }) { error("Retried") })
    }

    @Test
    fun anEditDuringAuthorizationAndAConcurrentReconnectCannotSendOldWork() = runBlocking {
        val a = queue()
        val gate = CompletableDeferred<Boolean>()
        val first = async(start = CoroutineStart.UNDISPATCHED) {
            uploads.resumeOne(a, { true }, { gate.await() }) { error("Obsolete") }
        }
        assertEquals(Upload.BUSY, uploads.resumeOne(a, { true }, { true }) { error("Concurrent") })
        drafts.save(a, id, "revision", "v1", enqueue = true)
        gate.complete(true)
        assertEquals(Upload.STALE, first.await())
        assertEquals("revision", drafts.pending(a).single().body)
        val late = uploads.resumeOne(a, { true }, { true }) {
            drafts.save(a, id, "latest", "v1", enqueue = true)
            "v2"
        }
        assertEquals(Upload.STALE, late)
        assertEquals("latest", drafts.pending(a).single().body)
    }

    @Test
    fun aDropDuringValidationWaitsAndASwitchCancelsTheCall() = runBlocking {
        val a = queue()
        var online = true
        val result = uploads.resumeOne(a, { online }, {
            online = false
            true
        }) { error("Connection lost") }
        assertEquals(Upload.WAITING, result)
        val gate = CompletableDeferred<Boolean>()
        val request = async(start = CoroutineStart.UNDISPATCHED) {
            uploads.resumeOne(a, { true }, { gate.await() }) { error("Owner changed") }
        }
        phone.signIn("two")
        gate.complete(true)
        request.join()
        assertTrue(request.isCancelled)
        assertFalse(phone.isCurrent(a))
        assertEquals(Upload.STALE, uploads.resumeOne(a, { true }, { true }) { error("Old") })
        val b = checkNotNull(phone.session)
        assertEquals(Upload.IDLE, uploads.resumeOne(b, { true }, { true }) { error("Other") })
    }
}
