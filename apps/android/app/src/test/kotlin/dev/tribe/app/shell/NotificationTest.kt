package dev.tribe.app.shell

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test

class NotificationTest {
    private val routes = SessionRoutes { 0L }
    private val fields = mapOf("account" to "one", "route" to "studio")
    private val neutral = SessionRoutes.Notice.Neutral

    @Test
    fun theCorrectAccountStillRequiresFreshEligibility() = runBlocking {
        routes.signIn("one")
        val tag = routes.session
        val first = routes.notification(tag, fields) as SessionRoutes.Notice.Check
        assertSame(tag, first.request.session)
        assertNull(routes.complete(first.request, allowed = false))
        assertNull(routes.complete(first.request, allowed = true))
        val next = routes.notification(tag, fields) as SessionRoutes.Notice.Check
        assertEquals(Landing.STUDIO, routes.complete(next.request, allowed = true))
        assertNull(routes.complete(next.request, allowed = true))
    }

    @Test
    fun noAccountOrAnOldDeliveryNeverDefersANotification() = runBlocking {
        routes.request("library")
        assertSame(neutral, routes.notification(null, fields))
        assertNull(routes.signIn("one"))
        val a = routes.session
        routes.signIn("two")
        assertSame(neutral, routes.notification(a, fields))
        assertSame(neutral, routes.notification(routes.session, fields))
        routes.signIn("one")
        assertSame(neutral, routes.notification(a, fields))
        routes.signOut()
        assertSame(neutral, routes.notification(a, fields))
        assertNull(routes.signIn("one"))
    }

    @Test
    fun aNeutralTapInvalidatesAnyOutstandingDecision() = runBlocking {
        routes.signIn("one")
        val tag = routes.session
        val invalid = listOf(
            emptyMap(), fields - "account", fields - "route", fields + ("account" to "two"),
            fields + ("route" to "library?item=1"), fields + ("route" to "send"),
            fields + ("route" to "https://example.org"), fields + ("url" to "untrusted"),
            fields + ("private" to "extra"), fields + ("account" to " one"),
        )
        for (input in invalid) {
            val before = checkNotNull(routes.request("library"))
            assertSame(neutral, routes.notification(tag, input))
            assertNull(routes.complete(before, allowed = true))
        }
    }
}
