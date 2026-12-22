package dev.tribe.app.net

import org.junit.Assert.assertEquals
import org.junit.Test

class NetworkStatusTest {
    @Test
    fun aLineCountsOnlyAfterAndroidHasTriedIt() {
        val line = DefaultNetwork<String>()
        assertEquals(Network.NONE, line.now)
        line.available("wifi")
        assertEquals("a new line is not a line yet", Network.NONE, line.now)
        line.capabilities("wifi", Network.LOGIN)
        assertEquals(Network.LOGIN, line.now)
        line.capabilities("wifi", Network.OPEN)
        assertEquals(Network.OPEN, line.now)
        line.lost("wifi")
        assertEquals(Network.NONE, line.now)
        line.capabilities("wifi", Network.OPEN)
        assertEquals("late news of a lost line change nothing", Network.NONE, line.now)
        line.available("mobile")
        line.blocked("mobile", false)
        assertEquals(Network.NONE, line.now)
        line.capabilities("mobile", Network.METERED)
        assertEquals(Network.METERED, line.now)
    }

    @Test
    fun aLateLossOfTheOldLineCannotUndoTheNewOne() {
        val line = DefaultNetwork<String>()
        line.available("first")
        line.blocked("first", true)
        line.capabilities("first", Network.OPEN)
        assertEquals("Android holds this line back", Network.NONE, line.now)
        line.available("other")
        line.capabilities("other", Network.OPEN)
        line.lost("first")
        line.blocked("first", true)
        line.capabilities("first", Network.NONE)
        assertEquals(Network.OPEN, line.now)
        line.blocked("other", true)
        line.available("other")
        assertEquals(Network.NONE, line.now)
        line.blocked("other", false)
        assertEquals(Network.OPEN, line.now)
    }
}
