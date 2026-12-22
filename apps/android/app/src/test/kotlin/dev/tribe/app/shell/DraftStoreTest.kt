package dev.tribe.app.shell

import java.io.IOException
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Rows in memory that fail when a test says so. */
internal class PlannedRows : DraftRows {
    val rows = linkedMapOf<UUID, Pair<String, Draft>>()
    var broken = false
    var locked = false
    var onWrite = {}

    override suspend fun write(owner: SessionRoutes.Session, draft: Draft) {
        if (broken) throw IOException()
        onWrite()
        rows[draft.id] = owner.accountId to draft
    }

    override suspend fun readAll(owner: SessionRoutes.Session): List<Draft> {
        if (broken) throw IOException()
        return rows.values.filter { it.first == owner.accountId }.map { it.second }
    }

    override suspend fun discard(id: UUID) {
        rows.remove(id)
    }

    override suspend fun clear(): Boolean {
        if (locked) throw IOException()
        rows.clear()
        return true
    }
}

class DraftStoreTest {
    private val id = UUID.randomUUID()
    private val match = "\"v1\""
    private val files = PlannedRows()
    private val routes = SessionRoutes(files) { 0L }
    private val drafts get() = routes.drafts

    private suspend fun login(account: String, personal: Boolean = true): SessionRoutes.Session {
        routes.signIn(account, personal)
        return checkNotNull(routes.session)
    }

    @Test
    fun theTextAndItsPutSurviveAReloadAsOneRow() = runBlocking {
        val a = login("author")
        val body = "नया विचार".repeat(5000)
        assertEquals(Saved.DISK, drafts.save(a, id, body, match, enqueue = true))
        val put = drafts.pending(a).single()
        assertEquals(1, files.rows.size)
        assertFalse(put.toString().contains("विचार"))
        val reloaded = DraftStore(files) { routes.session }
        assertTrue(reloaded.restore(a))
        val retry = reloaded.pending(a).single()
        assertEquals(put.operation, retry.operation)
        assertEquals(match, retry.ifMatch)
        assertEquals(body, reloaded.get(a, id)?.body)
        assertEquals(Saved.DISK, reloaded.settle(a, retry, "\"v2\""))
        assertTrue(reloaded.pending(a).isEmpty())
        assertEquals("\"v2\"", reloaded.get(a, id)?.ifMatch)
        assertNull(files.readAll(a).single().operation)
        assertEquals(Saved.STALE, reloaded.settle(a, retry, "\"v3\""))
    }

    @Test
    fun aNewerEditOwnsTheUploadAndAnotherAccountCannotResumeIt() = runBlocking {
        val a = login("author")
        drafts.save(a, id, "before", match, enqueue = true)
        val old = drafts.pending(a).single()
        drafts.save(a, id, "after", match, enqueue = true)
        val latest = drafts.pending(a).single()
        assertNotEquals(old.operation, latest.operation)
        assertEquals(Saved.STALE, drafts.settle(a, old, "\"other\""))
        assertEquals("after", drafts.pending(a).single().body)
        val b = login("reader")
        assertNull(drafts.get(b, id))
        assertNull(drafts.get(a, id))
        assertTrue(drafts.pending(b).isEmpty())
        assertEquals(Saved.STALE, drafts.settle(b, latest, match))
        assertEquals(Saved.STALE, drafts.save(a, id, "late", match, enqueue = true))
        assertTrue(files.rows.isEmpty())
        val again = login("author")
        assertNull(drafts.get(again, id))
    }

    @Test
    fun aSharedPhoneAndABrokenDiskKeepEditsInMemoryOnly() = runBlocking {
        val shared = login("shared", personal = false)
        assertEquals(Saved.MEMORY, drafts.save(shared, id, "note", match))
        assertTrue(files.rows.isEmpty())
        assertEquals("note", drafts.get(shared, id)?.body)
        files.broken = true
        val a = login("author")
        assertEquals(Saved.MEMORY, drafts.save(a, id, "private", match, enqueue = true))
        assertEquals("private", drafts.pending(a).single().body)
        files.broken = false
        assertEquals(Saved.MEMORY, drafts.save(a, id, "revised", match))
        assertTrue(files.rows.isEmpty())
        routes.signOut()
        assertNull(drafts.get(a, id))
        assertTrue(drafts.pending(a).isEmpty())
    }

    @Test
    fun aFailedReadNeverQueuesAPartialSet() = runBlocking {
        val a = login("author")
        drafts.save(a, id, "valid", match, enqueue = true)
        files.broken = true
        val copy = DraftStore(files) { routes.session }
        assertFalse(copy.restore(a))
        assertTrue(copy.pending(a).isEmpty())
        files.broken = false
        assertEquals(Saved.MEMORY, copy.save(a, id, "local change", match))
        assertEquals("local change", copy.get(a, id)?.body)
        routes.signOut()
        assertTrue(files.rows.isEmpty())
    }

    @Test
    fun aRetiredOwnerDoesNotShowThePreviousAccountToTheNextOne() = runBlocking {
        val a = login("author")
        drafts.save(a, id, "first", match, enqueue = true)
        val old = DraftStore(files) { routes.session }
        assertTrue(old.restore(a))
        val sent = old.pending(a).single()
        val b = login("reader")
        assertNull(old.get(b, id))
        assertTrue(old.pending(b).isEmpty())
        assertEquals(Saved.STALE, old.settle(b, sent, match))
        assertEquals(Saved.STALE, old.save(b, id, "another", match))
    }

    @Test
    fun aFailedRewriteCannotBringBackAReplacedPut() = runBlocking {
        val a = login("author")
        val other = UUID.randomUUID()
        drafts.save(a, id, "before", match, enqueue = true)
        drafts.save(a, other, "sent", match, enqueue = true)
        val sent = drafts.pending(a).single { it.id == other }
        files.broken = true
        assertEquals(Saved.MEMORY, drafts.save(a, id, "replaced", match))
        assertEquals(Saved.MEMORY, drafts.settle(a, sent, "\"v2\""))
        files.broken = false
        assertTrue(drafts.pending(a).isEmpty())
        assertEquals("replaced", drafts.get(a, id)?.body)
        assertTrue(files.rows.isEmpty())
    }

    @Test
    fun nobodyComesInUntilTheDraftsOfThePersonBeforeAreGone() = runBlocking {
        val a = login("author")
        assertEquals(Saved.DISK, drafts.save(a, id, "body", match))
        files.locked = true
        routes.signIn("reader", personal = true)
        assertNull("The drafts of the person before are still on the disk", routes.session)
        assertNull(drafts.get(a, id))
        files.locked = false
        routes.signIn("reader", personal = true)
        assertEquals("reader", routes.session?.accountId)
        assertTrue(files.rows.isEmpty())
    }

    @Test
    fun aSwitchWaitsForAWriteAndThenErasesIt() = runBlocking {
        val a = login("author")
        val entered = CountDownLatch(1)
        val release = CountDownLatch(1)
        files.onWrite = {
            entered.countDown()
            check(release.await(5, TimeUnit.SECONDS))
        }
        val save = async(start = CoroutineStart.UNDISPATCHED) {
            drafts.save(a, id, "draft", match, enqueue = true)
        }
        try {
            assertTrue(entered.await(5, TimeUnit.SECONDS))
            val switch = async(start = CoroutineStart.UNDISPATCHED) { login("reader") }
            assertNull(routes.session)
            assertNull(drafts.get(a, id))
            release.countDown()
            val b = switch.await()
            assertEquals(Saved.STALE, save.await())
            assertNull(drafts.get(b, id))
            assertTrue(files.rows.isEmpty())
        } finally {
            release.countDown()
        }
    }
}
