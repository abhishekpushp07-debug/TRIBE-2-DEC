package dev.tribe.app.shell

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NetworkStatusTest {
    @Test
    fun startupPortalDropAndValidatedReconnection() {
        val status = DefaultNetwork<String>()
        assertTrue(status.offline)
        status.available("wifi")
        status.capabilities("wifi", usable = false)
        assertTrue(status.offline)
        status.capabilities("wifi", usable = true)
        assertFalse(status.offline)
        status.lost("wifi")
        assertTrue(status.offline)
        status.capabilities("wifi", usable = true)
        assertTrue(status.offline)
        status.available("mobile")
        status.blocked("mobile", false)
        assertTrue("Unblocked is insufficient until Android validates the new network", status.offline)
        status.capabilities("mobile", usable = true)
        assertFalse(status.offline)
    }

    @Test
    fun aStaleLossOrBlockCannotUndoAHandoff() {
        val status = DefaultNetwork<String>()
        status.available("first")
        status.blocked("first", true)
        status.capabilities("first", usable = true)
        assertTrue(status.offline)
        status.available("other")
        status.capabilities("other", usable = true)
        status.lost("first")
        status.blocked("first", true)
        status.capabilities("first", usable = false)
        assertFalse(status.offline)
        status.blocked("other", true)
        status.available("other")
        assertTrue(status.offline)
        status.blocked("other", false)
        assertFalse(status.offline)
    }
}
