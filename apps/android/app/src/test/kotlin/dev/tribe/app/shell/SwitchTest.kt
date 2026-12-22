package dev.tribe.app.shell

import dev.tribe.app.net.Login
import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Only fixtures can activate an account without an identity response. */
internal suspend fun SessionRoutes.signIn(accountId: String, personal: Boolean = false) =
    signIn(accountId, personal) { accountId }

class SwitchTest {
    @Test
    fun cancelAndForgetBeforeVerificationThenAllowAccess() = runBlocking {
        var record = PhoneRecord.create()
        val events = mutableListOf<String>()
        val phone = SessionRoutes(forgetLogin = {
            record = record.signOut()
            events.add("clear")
        }) { 0L }
        phone.signIn("one", personal = true)
        record = record.personal(Login("one", "local", "number"))
        events.clear()
        val a = checkNotNull(phone.session)
        val id = UUID.randomUUID()
        phone.drafts.save(a, id, "draft", "v1", enqueue = true)
        assertTrue(phone.work.pushToken.set(a, "push"))
        assertTrue(phone.work.signedLink.set(a, "temporary"))
        assertEquals("push", phone.work.pushToken.get(a))
        val inFlight = async(start = CoroutineStart.UNDISPATCHED) {
            phone.work.run<Unit>(a) { awaitCancellation() }
        }
        phone.signIn("two", personal = false) {
            yield()
            assertTrue(inFlight.isCancelled)
            assertNull(phone.session)
            assertNull(record.login)
            assertEquals(setOf("number"), record.numbers)
            assertNull(phone.work.pushToken.get(a))
            assertTrue(phone.drafts.pending(a).isEmpty())
            events.add("verify")
            "two"
        }
        val b = checkNotNull(phone.session)
        assertEquals("two", b.accountId)
        assertEquals(listOf("clear", "verify"), events)
        assertNull(phone.work.pushToken.get(b))
        assertNull(phone.work.signedLink.get(b))
        assertFalse(phone.work.signedLink.set(a, "late"))
        assertNull(phone.work.run<Unit>(a) { error("Old call started") })
        assertEquals("current", phone.work.run(b) { "current" })
        phone.signOut()
        assertNull(phone.session)
    }

    @Test
    fun failedVerificationDoesNotLeaveADeferredRouteOrASession() = runBlocking {
        val phone = SessionRoutes { 0L }
        for (identity in listOf(null, "other")) {
            phone.request("library")
            assertNull(phone.signIn("one") { identity })
            assertNull(phone.session)
            assertNull(phone.signIn("one"))
            phone.signOut()
        }
        phone.request("library")
        val failed = runCatching { phone.signIn("one") { throw IOException() } }
        assertTrue(failed.exceptionOrNull() is IOException)
        assertNull(phone.session)
        assertNull(phone.signIn("two"))
    }

    @Test
    fun slowerValidationCannotReviveAReplacedOrLoggedOutAccount() = runBlocking {
        val phone = SessionRoutes { 0L }
        val gate = CompletableDeferred<String?>()
        val old = async(start = CoroutineStart.UNDISPATCHED) { phone.signIn("one") { gate.await() } }
        assertNull(phone.session)
        phone.signIn("two")
        gate.complete("one")
        assertNull(old.await())
        assertEquals("two", phone.session?.accountId)
        val pending = CompletableDeferred<String?>()
        val logout = async(start = CoroutineStart.UNDISPATCHED) { phone.signIn("three") { pending.await() } }
        phone.signOut()
        pending.complete("three")
        assertNull(logout.await())
        assertNull(phone.session)
    }

    @Test
    fun credentialFailureStillRevokesTheSessionAndDiscardsQueuedData() = runBlocking {
        var broken = false
        val phone = SessionRoutes(forgetLogin = { if (broken) throw IOException() }) { 0L }
        phone.signIn("one")
        val a = checkNotNull(phone.session)
        phone.drafts.save(a, UUID.randomUUID(), "draft", "v1", enqueue = true)
        broken = true
        val failed = runCatching { phone.signIn("two") { error("Verified after failed cleanup") } }
        assertTrue(failed.exceptionOrNull() is IOException)
        assertNull(phone.session)
        assertTrue(phone.drafts.pending(a).isEmpty())
        broken = false
        phone.signIn("two")
        assertTrue(phone.drafts.pending(checkNotNull(phone.session)).isEmpty())
    }
}
