package dev.tribe.app.shell

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class SessionRoutesTest {
    private var time = 1L
    private val routes = SessionRoutes { time }

    @Test
    fun authenticationStartsOneFreshCheckWithoutOpeningTheRoute() = runBlocking {
        assertNull(routes.request("library"))
        assertNull(routes.session)
        val request = checkNotNull(routes.signIn("one"))
        assertSame(routes.session, request.session)
        assertEquals(Landing.LIBRARY, request.landing)
        assertNull(routes.complete(request, allowed = false))
        assertNull(routes.complete(request, allowed = true))
    }

    @Test
    fun pendingIntentExpiresAndNeverCrossesSignOut() = runBlocking {
        routes.request("studio")
        time += 60_000L
        assertNull(routes.signIn("one"))
        routes.signOut()
        routes.request("library")
        routes.signOut()
        assertNull(routes.signIn("two"))
    }

    @Test
    fun onlyCanonicalRouteIdsCanStartACheck() = runBlocking {
        routes.signIn("one")
        for (id in listOf("", "STUDIO", " library", "library?enrol=1", "https://example.org", "buy", "studio/")) {
            assertNull(routes.request(id))
        }
        for (target in Landing.entries) {
            val request = checkNotNull(routes.request(target.id))
            assertSame(target, routes.complete(request, allowed = true))
            assertNull(routes.complete(request, allowed = true))
        }
    }

    @Test
    fun latestTapWinsEvenForTheSameDestination() = runBlocking {
        routes.signIn("one")
        val old = checkNotNull(routes.request("studio"))
        val latest = checkNotNull(routes.request("studio"))
        assertNull(routes.complete(old, allowed = true))
        assertEquals(Landing.STUDIO, routes.complete(latest, allowed = true))
    }

    @Test
    fun returningToTheSameAccountCannotReviveOldWork() = runBlocking {
        routes.signIn("one")
        val old = checkNotNull(routes.request("account_notices"))
        routes.signIn("two")
        assertFalse(routes.isCurrent(old.session))
        routes.signIn("one")
        val fresh = checkNotNull(routes.session)
        assertTrue(fresh.generation > old.session.generation)
        assertFalse(routes.isCurrent(old.session))
        assertNull(routes.complete(old, allowed = true))
        assertTrue(routes.isCurrent(fresh))
        routes.signOut()
        assertFalse(routes.isCurrent(fresh))
    }

    @Test
    fun anUnrelatedInstanceCannotCompleteAnIdenticalRequest() = runBlocking {
        routes.signIn("one")
        val actual = checkNotNull(routes.request("library"))
        val other = SessionRoutes { time }
        other.signIn("one")
        val unrelated = checkNotNull(other.request("library"))
        assertFalse(routes.isCurrent(unrelated.session))
        assertNull(routes.complete(unrelated, allowed = true))
        assertEquals(Landing.LIBRARY, routes.complete(actual, allowed = true))
    }

    @Test
    fun rejectedTapReplacesADeferredLandingWithoutPreventingSignIn() = runBlocking {
        assertNull(routes.request("library"))
        assertNull(routes.request("not_a_route"))
        assertNull(routes.signIn("one"))
        assertEquals("one", routes.session?.accountId)
    }

    @Test
    fun rejectedTapDuringVerificationDropsTheDestinationOnly() = runBlocking {
        val identity = CompletableDeferred<String?>()
        routes.request("studio")
        val pending = async(start = CoroutineStart.UNDISPATCHED) { routes.signIn("one") { identity.await() } }
        assertNull(routes.request(""))
        identity.complete("one")
        assertNull(pending.await())
        assertEquals("one", routes.session?.accountId)
    }

    @Test
    fun rejectedTapRetiresAResponseButAllowsANewRequest() = runBlocking {
        routes.signIn("one")
        val before = checkNotNull(routes.request("account_notices"))
        assertNull(routes.request("library?enrol=1"))
        assertNull(routes.complete(before, allowed = true))
        val fresh = checkNotNull(routes.request("library"))
        assertSame(before.session, fresh.session)
        assertEquals(Landing.LIBRARY, routes.complete(fresh, allowed = true))
        assertNull(routes.complete(fresh, allowed = true))
    }
}
