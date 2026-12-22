package dev.tribe.app.shell

import java.io.File
import java.security.KeyStoreException
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class DraftStoreTest {
    @get:Rule val folder = TemporaryFolder()
    private val id = UUID.randomUUID()
    private val match = "\"v1\""
    private var secret: SecretKey? = null
    private var unavailable = false
    private val directory by lazy { File(folder.root, "drafts") }
    private var onCreate = {}
    private val files by lazy {
        DraftFiles(directory, forgetKey = { secret = null }) { create ->
            if (unavailable) throw KeyStoreException()
            if (create) onCreate()
            secret ?: if (create) {
                KeyGenerator.getInstance("AES").generateKey().also { secret = it }
            } else {
                throw KeyStoreException()
            }
        }
    }
    private val routes by lazy { SessionRoutes(draftFiles = files) { 0L } }
    private val drafts get() = routes.drafts

    private suspend fun login(account: String, personal: Boolean = true): SessionRoutes.Session {
        routes.signIn(account, personal)
        return checkNotNull(routes.session)
    }

    @Test
    fun bodyAndPutSurviveReloadInOneEncryptedFile() = runBlocking {
        val a = login("author")
        val body = "नया विचार".repeat(5000)
        assertEquals(Saved.DISK, drafts.save(a, id, body, match, enqueue = true))
        val put = drafts.pending(a).single()
        val file = directory.listFiles().orEmpty().single()
        assertFalse(file.name.contains("author"))
        assertFalse(file.readBytes().decodeToString().contains("विचार"))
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
        assertEquals(null, files.readAll(a).single().operation)
        assertEquals(Saved.STALE, reloaded.settle(a, retry, "\"v3\""))
    }

    @Test
    fun newerEditOwnsTheUploadAndAnotherAccountCannotResumeIt() = runBlocking {
        val a = login("author")
        drafts.save(a, id, "before", match, enqueue = true)
        val old = drafts.pending(a).single()
        drafts.save(a, id, "after", match, enqueue = true)
        val latest = drafts.pending(a).single()
        assertNotEquals(old.operation, latest.operation)
        assertEquals(Saved.STALE, drafts.settle(a, old, "\"other\""))
        assertEquals("after", drafts.pending(a).single().body)
        val b = login("reader")
        assertNull(secret)
        assertNull(drafts.get(b, id))
        assertNull(drafts.get(a, id))
        assertTrue(drafts.pending(b).isEmpty())
        assertEquals(Saved.STALE, drafts.settle(b, latest, match))
        assertEquals(Saved.STALE, drafts.save(a, id, "late", match, enqueue = true))
        assertTrue(directory.listFiles().orEmpty().isEmpty())
        val again = login("author")
        assertNull(drafts.get(again, id))
    }

    @Test
    fun sharedPhonesAndUnavailableKeysKeepOnlyCurrentEditsInMemory() = runBlocking {
        val shared = login("shared", personal = false)
        assertEquals(Saved.MEMORY, drafts.save(shared, id, "note", match))
        assertNull(secret)
        assertTrue(drafts.pending(shared).isEmpty())
        assertEquals("note", drafts.get(shared, id)?.body)
        unavailable = true
        val a = login("author")
        assertEquals(Saved.MEMORY, drafts.save(a, id, "private", match, enqueue = true))
        assertEquals("private", drafts.pending(a).single().body)
        unavailable = false
        assertEquals(Saved.MEMORY, drafts.save(a, id, "revised", match))
        assertTrue(directory.listFiles().orEmpty().isEmpty())
        routes.signOut()
        assertNull(drafts.get(a, id))
        assertTrue(drafts.pending(a).isEmpty())
    }

    @Test
    fun damagedRecoveryNeverQueuesAPartialSetOrWritesInPlainText() = runBlocking {
        val a = login("author")
        drafts.save(a, id, "valid", match, enqueue = true)
        drafts.save(a, UUID.randomUUID(), "other", match, enqueue = true)
        val file = directory.listFiles().orEmpty().last()
        file.writeBytes(byteArrayOf(2, 0, 0))
        val copy = DraftStore(files) { routes.session }
        assertFalse(copy.restore(a))
        assertTrue(copy.pending(a).isEmpty())
        assertEquals(Saved.MEMORY, copy.save(a, id, "local change", match))
        assertEquals("local change", copy.get(a, id)?.body)
        routes.signOut()
        assertNull(secret)
        assertTrue(directory.listFiles().orEmpty().isEmpty())
    }

    @Test
    fun directReplayAfterSwitchFailsEvenWithTheOldKeyAndCounter() = runBlocking {
        val a = login("author")
        drafts.save(a, id, "first", match, enqueue = true)
        val original = secret
        val file = directory.listFiles().orEmpty().single()
        val bytes = file.readBytes()
        routes.signOut()
        assertNull(secret)
        assertFalse(file.exists())
        val next = SessionRoutes(draftFiles = files) { 0L }
        next.signIn("author", personal = true)
        val b = checkNotNull(next.session)
        assertEquals(a.generation, b.generation)
        secret = original
        file.parentFile?.mkdirs()
        file.writeBytes(bytes)
        assertFalse(next.drafts.restore(b))
        assertNull(next.drafts.get(b, id))
        assertTrue(next.drafts.pending(b).isEmpty())
    }

    @Test
    fun retiredOwnerDoesNotExposeThePreviousAccountToTheNextOne() = runBlocking {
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
    fun uncommittedTemporaryFileDoesNotHideValidDrafts() = runBlocking {
        val a = login("author")
        drafts.save(a, id, "committed", match, enqueue = true)
        val orphan = File(directory, "pending.tmp").apply { writeText("interrupted") }
        val copy = DraftStore(files) { routes.session }
        assertTrue(copy.restore(a))
        assertFalse(orphan.exists())
        assertEquals("committed", copy.pending(a).single().body)
    }

    @Test
    fun failedRewriteAndAckCannotRestoreSupersededOperations() = runBlocking {
        val a = login("author")
        val other = UUID.randomUUID()
        drafts.save(a, id, "before", match, enqueue = true)
        drafts.save(a, other, "sent", match, enqueue = true)
        val sent = drafts.pending(a).single { it.id == other }
        unavailable = true
        assertEquals(Saved.MEMORY, drafts.save(a, id, "replaced", match))
        assertEquals(Saved.MEMORY, drafts.settle(a, sent, "\"v2\""))
        unavailable = false
        assertTrue(drafts.pending(a).isEmpty())
        assertEquals("replaced", drafts.get(a, id)?.body)
        assertTrue(directory.listFiles().orEmpty().isEmpty())
        val copy = DraftStore(files) { routes.session }
        assertFalse(copy.restore(a))
        assertTrue(copy.pending(a).isEmpty())
    }

    @Test
    fun failedKeyAndFileRemovalBlocksActivationUntilCleanupCanComplete() = runBlocking {
        var locked = false
        val storage = DraftFiles(directory, forgetKey = {
            if (locked) throw KeyStoreException()
            secret = null
        }) { KeyGenerator.getInstance("AES").generateKey().also { secret = it } }
        val phone = SessionRoutes(draftFiles = storage) { 0L }
        phone.signIn("author", personal = true)
        val a = checkNotNull(phone.session)
        assertEquals(Saved.DISK, phone.drafts.save(a, id, "body", match))
        val blocked = File(directory, "unavailable").apply { mkdir() }
        val hold = File(blocked, "busy").apply { createNewFile() }
        locked = true
        phone.signIn("reader", personal = true)
        assertNull("No new session until the draft key or files can be removed", phone.session)
        assertNull(phone.drafts.get(a, id))
        hold.delete()
        locked = false
        phone.signIn("reader", personal = true)
        assertEquals("reader", phone.session?.accountId)
        assertNull(secret)
        assertTrue(directory.listFiles().orEmpty().isEmpty())
    }

    @Test
    fun switchWaitsForAWriteThenErasesItAndItsKey() = runBlocking {
        val a = login("author")
        val entered = CountDownLatch(1)
        val release = CountDownLatch(1)
        onCreate = {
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
            assertNull(secret)
            assertTrue(directory.listFiles().orEmpty().isEmpty())
        } finally {
            release.countDown()
        }
    }
}
