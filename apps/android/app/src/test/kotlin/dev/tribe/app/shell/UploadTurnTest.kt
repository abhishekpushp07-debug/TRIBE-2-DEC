package dev.tribe.app.shell

import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class UploadTurnTest {
    private val phone = SessionRoutes { 0L }
    private val store = phone.drafts
    private val uploads = phone.uploads

    private suspend fun queue(): SessionRoutes.Session {
        phone.signIn("one")
        val tag = checkNotNull(phone.session)
        for (name in listOf("first", "second", "third")) {
            store.save(tag, UUID.randomUUID(), name, "v1", enqueue = true)
        }
        return tag
    }

    @Test
    fun lostAndInvalidRepliesLetOtherDraftsThrough() = runBlocking {
        val tag = queue()
        val (a, b, c) = store.pending(tag)
        val allowed = mutableListOf<Draft>()
        suspend fun send(reply: String?) = uploads.resumeOne(tag, { true }, {
            allowed.add(it)
        }) {
            assertSame(allowed.last(), it)
            reply
        }
        assertEquals(Upload.WAITING, send(null))
        assertSame(b, store.next(tag))
        assertEquals(Upload.WAITING, send(""))
        assertSame(c, store.next(tag))
        assertEquals(Upload.SENT, send("v2"))
        assertEquals(listOf(a, b), store.pending(tag))
        assertEquals(Upload.SENT, send("v3"))
        assertEquals(Upload.SENT, send("v4"))
        assertEquals(listOf(a, b, c, a, b), allowed)
        assertTrue(store.pending(tag).isEmpty())
        assertEquals("v3", store.get(tag, a.id)?.ifMatch)
    }

    @Test
    fun authorizationTimeoutAndTransportFailureKeepTheirPlaceInRotation() = runBlocking {
        val tag = queue()
        val (a, b, c) = store.pending(tag)
        assertEquals(Upload.WAITING, uploads.resumeOne(tag, { true }, { null }) { error("No grant") })
        assertEquals(listOf(b, c, a), store.pending(tag))
        assertEquals(Upload.WAITING, uploads.resumeOne(tag, { true }, { true }) { throw IOException() })
        assertEquals(listOf(c, a, b), store.pending(tag))
        assertEquals(Upload.DENIED, uploads.resumeOne(tag, { true }, { false }) { error("Denied") })
        assertEquals(listOf(a, b), store.pending(tag))
        assertEquals(c.body, store.get(tag, c.id)?.body)
    }

    @Test
    fun busyAndOfflineChecksLeaveTheQueueAlone() = runBlocking {
        val tag = queue()
        val initial = store.pending(tag)
        val (a, b, c) = initial
        assertEquals(Upload.WAITING, uploads.resumeOne(tag, { false }, { error("Offline") }) { null })
        assertEquals(initial, store.pending(tag))
        val gate = CompletableDeferred<Boolean?>()
        val call = async(start = CoroutineStart.UNDISPATCHED) {
            uploads.resumeOne(tag, { true }, { gate.await() }) { null }
        }
        val active = store.pending(tag)
        assertEquals(Upload.BUSY, uploads.resumeOne(tag, { true }, { error("Busy") }) { null })
        assertEquals(active, store.pending(tag))
        gate.complete(null)
        assertEquals(Upload.WAITING, call.await())
        assertEquals(listOf(b, c, a), store.pending(tag))
    }

    @Test
    fun lateFailureNeverRestoresAnEditedOrSignedOutDraft() = runBlocking {
        val tag = queue()
        val (a, b, c) = store.pending(tag)
        val late = uploads.resumeOne(tag, { true }, { true }) {
            store.save(tag, a.id, "new", "v1", enqueue = true)
            null
        }
        assertEquals(Upload.WAITING, late)
        val edited = checkNotNull(store.get(tag, a.id))
        assertEquals("new", edited.body)
        assertEquals(listOf(edited, b, c), store.pending(tag))
        assertEquals(Upload.WAITING, uploads.resumeOne(tag, { true }, { null }) { null })
        assertEquals(listOf(b, c, edited), store.pending(tag))
        val gate = CompletableDeferred<String?>()
        val call = async(start = CoroutineStart.UNDISPATCHED) {
            uploads.resumeOne(tag, { true }, { true }) { gate.await() }
        }
        phone.signIn("two")
        call.join()
        assertTrue(call.isCancelled)
        assertTrue(store.pending(checkNotNull(phone.session)).isEmpty())
    }
}
