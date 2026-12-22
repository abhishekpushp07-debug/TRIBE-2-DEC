package dev.tribe.app.shell

import java.io.File
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import javax.crypto.KeyGenerator
import kotlin.random.Random
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class QueryCacheTest {
    @get:Rule val folder = TemporaryFolder()
    private val key = KeyGenerator.getInstance("AES").generateKey()
    private var clock = 100L
    private val target = Landing.LIBRARY
    private val fresh = "public, max-age=60"
    private val files by lazy { QueryFiles(folder.root) { key } }
    private val routes by lazy { SessionRoutes(files) { clock } }
    private val queries get() = routes.queries

    private suspend fun login(id: String, personal: Boolean = true): SessionRoutes.Session {
        routes.signIn(id, personal)
        return checkNotNull(routes.session)
    }

    private suspend fun save(tag: SessionRoutes.Session, policy: String? = fresh): Boolean =
        queries.publish(checkNotNull(queries.begin(tag, target)), ScreenState.Ready("private-view"), "public-summary", policy) {}

    private fun stored(): File = checkNotNull(folder.root.listFiles()).single()

    @Test
    fun publicProjectionReloadsButPrivateViewNeverEntersTheFile() = runBlocking {
        val tag = login("one")
        var visible = ""
        assertTrue(queries.publish(checkNotNull(queries.begin(tag, target)), ScreenState.Ready("private-view"), "public-summary", fresh) {
            visible = (it as ScreenState.Ready).data
        })
        assertEquals("private-view", visible)
        assertEquals("public-summary", queries.read(tag, target))
        val bytes = stored().readBytes()
        assertFalse(bytes.decodeToString().contains("public-summary"))
        assertFalse(bytes.decodeToString().contains("private-view"))
        assertFalse(stored().name.contains("one"))
        clock += 60_000
        assertNull(queries.read(tag, target))
        assertTrue(folder.root.listFiles().orEmpty().isEmpty())
    }

    @Test
    fun noStorePrivateSharedAndAccessChangesEvictAnySavedSummary() = runBlocking {
        val active = login("one")
        for (header in listOf(null, "private", "public", "no-store", "public, max-age=0", "$fresh, NO-STORE")) {
            assertTrue(save(active))
            assertTrue(save(active, header))
            assertNull(queries.read(active, target))
        }
        assertTrue(save(active))
        assertTrue(queries.publish(checkNotNull(queries.begin(active, target)), ScreenState.AccessChanged, "stale", fresh) {})
        assertNull(queries.read(active, target))
        val shared = login("one", personal = false)
        assertTrue(save(shared))
        assertNull(queries.read(shared, target))
        assertTrue(folder.root.listFiles().orEmpty().isEmpty())
    }

    @Test
    fun unreadableAndForeignRecordsAreMisses() = runBlocking {
        val first = login("one")
        assertTrue(save(first))
        val file = stored()
        val bytes = file.readBytes()
        file.writeBytes(bytes.clone().also { it[20] = (it[20].toInt() xor 1).toByte() })
        assertNull(queries.read(first, target))
        assertFalse(file.exists())
        file.writeBytes(byteArrayOf(1, 2))
        assertNull(queries.read(first, target))
        file.writeBytes(bytes)
        assertNull(QueryFiles(folder.root, version = 2) { key }.read(first, target) { clock })
        val other = login("two")
        assertFalse(file.exists())
        file.writeBytes(bytes)
        assertNull(queries.read(other, target))
        val again = login("one")
        file.writeBytes(bytes)
        assertNull(queries.read(again, target))
        val restarted = SessionRoutes(files) { clock }
        restarted.signIn("one", personal = true)
        val freshSession = checkNotNull(restarted.session)
        assertEquals(first.generation, freshSession.generation)
        file.writeBytes(bytes)
        assertNull(restarted.queries.read(freshSession, target))
    }

    @Test
    fun logoutEvictsEveryLandingAndOldCallbacksCannotRender() = runBlocking {
        val tag = login("one")
        for (landing in Landing.entries) {
            assertTrue(queries.publish(checkNotNull(queries.begin(tag, landing)), ScreenState.Ready("view"), "summary", fresh) {})
        }
        assertEquals(Landing.entries.size, folder.root.listFiles().orEmpty().size)
        val sent = checkNotNull(queries.begin(tag, target))
        routes.signOut()
        assertTrue(folder.root.listFiles().orEmpty().isEmpty())
        assertFalse(queries.publish(sent, ScreenState.Ready("view"), "summary", fresh) {
            error("Signed-out callback rendered")
        })
        assertNull(queries.read(tag, target))
    }

    @Test
    fun pausedWriteCannotRepopulateTheNewSession() = runBlocking {
        val started = CountDownLatch(1)
        val release = CountDownLatch(1)
        val blocked = QueryFiles(folder.root) {
            started.countDown()
            check(release.await(5, TimeUnit.SECONDS))
            key
        }
        val user = SessionRoutes(blocked) { clock }
        user.signIn("one", personal = true)
        val old = checkNotNull(user.session)
        val job = async(start = CoroutineStart.UNDISPATCHED) {
            user.queries.publish(checkNotNull(user.queries.begin(old, target)), ScreenState.Ready("old"), "summary", fresh) {
                error("Late response rendered")
            }
        }
        try {
            assertTrue(started.await(5, TimeUnit.SECONDS))
            val switching = async(start = CoroutineStart.UNDISPATCHED) { user.signIn("two", personal = true) }
            assertNull(user.session)
            release.countDown()
            switching.await()
            assertFalse(job.await())
            assertEquals("two", user.session?.accountId)
            assertTrue(folder.root.listFiles().orEmpty().isEmpty())
        } finally {
            release.countDown()
        }
    }

    @Test
    fun accessChangeWinsOverOlderDataAndConsumesItsTicket() = runBlocking {
        val a = login("one")
        val pending = checkNotNull(queries.begin(a, target))
        val denied = checkNotNull(queries.begin(a, target))
        assertTrue(queries.publish(denied, ScreenState.AccessChanged) {})
        for (ticket in listOf(pending, denied)) {
            assertFalse(queries.publish(ticket, ScreenState.Ready("late"), "summary", fresh) {
                error("Stale data overwrote a denial")
            })
        }
        assertTrue(folder.root.listFiles().orEmpty().isEmpty())
    }

    @Test
    fun pausedReadCannotCrossSwitchAndLatestTapWinsDuringClear() = runBlocking {
        var suspendRead = false
        val started = CountDownLatch(1)
        val release = CountDownLatch(1)
        val disk = QueryFiles(folder.root) {
            if (suspendRead) {
                started.countDown()
                check(release.await(5, TimeUnit.SECONDS))
            }
            key
        }
        val user = SessionRoutes(disk) { clock }
        user.signIn("one", personal = true)
        val old = checkNotNull(user.session)
        val ticket = checkNotNull(user.queries.begin(old, target))
        user.queries.publish(ticket, ScreenState.Ready("old"), "summary", fresh) {}
        suspendRead = true
        val reading = async(start = CoroutineStart.UNDISPATCHED) { user.queries.read(old, target) }
        try {
            assertTrue(started.await(5, TimeUnit.SECONDS))
            val switching = async(start = CoroutineStart.UNDISPATCHED) { user.signIn("two", personal = true) }
            assertNull(user.request("studio"))
            release.countDown()
            assertNull(reading.await())
            assertEquals(Landing.STUDIO, switching.await()?.landing)
            assertTrue(folder.root.listFiles().orEmpty().isEmpty())
            assertNull(user.signIn("three"))
        } finally {
            release.countDown()
        }
    }

    @Test
    fun failedCleanupDisablesDiskButOtherSlotsStillClearAndLiveResponsesRender() = runBlocking {
        val tag = login("one")
        val other = Landing.STUDIO
        val ticket = checkNotNull(queries.begin(tag, other))
        queries.publish(ticket, ScreenState.Ready("view"), "saved", fresh) {}
        val saved = stored()
        val orphan = File(folder.root, "summary-library.tmp").apply { writeText("partial") }
        val blocked = File(folder.root, "summary-library").apply { mkdir() }
        val obstacle = File(blocked, "busy").apply { createNewFile() }
        val current = login("two")
        assertFalse(orphan.exists())
        assertFalse(saved.exists())
        obstacle.delete()
        blocked.delete()
        var rendered = false
        val live = checkNotNull(queries.begin(current, target))
        assertTrue(queries.publish(live, ScreenState.Ready("fresh"), "public", fresh) { rendered = true })
        assertTrue(rendered)
        assertTrue(folder.root.listFiles().orEmpty().isEmpty())
        assertNull(queries.read(current, target))
        val next = login("three")
        assertTrue(save(next))
        assertEquals("public-summary", queries.read(next, target))
    }

    @Test
    fun twoHundredSeededSwitchTimingsRejectEveryLateResponse() = runBlocking {
        val random = Random(11)
        val cache = folder.newFolder("queries")
        val records = folder.newFolder("drafts")
        val user = SessionRoutes(QueryFiles(cache) { key }, DraftFiles(records, {}) { key }) { clock }
        val messages = mapOf("account" to "one", "route" to "studio")
        val id = UUID.randomUUID()
        var early = 0
        repeat(200) { trial ->
            user.signIn("one", personal = true)
            val a = checkNotNull(user.session)
            val late = random.nextInt(1000) > random.nextInt(1000)
            val sent = checkNotNull(user.queries.begin(a, target))
            user.drafts.save(a, id, "draft", "\"v1\"", enqueue = true)
            val put = user.drafts.pending(a).single()
            val personal = trial % 2 == 0
            if (late) user.signIn("two", personal)
            var rendered = false
            val accepted = user.queries.publish(sent, ScreenState.Ready("a"), "public-summary", fresh) {
                rendered = true
            }
            assertEquals(!late, accepted)
            assertEquals(!late, rendered)
            if (!late) {
                early++
                assertEquals("public-summary", user.queries.read(a, target))
                user.signIn("two", personal)
            }
            val b = checkNotNull(user.session)
            assertTrue(records.listFiles().orEmpty().isEmpty())
            assertTrue(cache.listFiles().orEmpty().isEmpty())
            assertNull(user.queries.read(a, target))
            assertNull(user.queries.read(b, target))
            assertNull(user.drafts.get(b, id))
            assertTrue(user.drafts.pending(b).isEmpty())
            assertEquals(Saved.STALE, user.drafts.settle(a, put, "\"v2\""))
            assertEquals(SessionRoutes.Notice.Neutral, user.notification(a, messages))
            assertEquals(SessionRoutes.Notice.Neutral, user.notification(b, messages))
        }
        assertTrue(early in 1..199)
    }
}
