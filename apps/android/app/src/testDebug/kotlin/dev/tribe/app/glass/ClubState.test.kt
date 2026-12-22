package dev.tribe.app.glass

import org.junit.Assert.assertEquals
import org.junit.Test

class ClubStateTest {
    @Test
    fun joinRequiresARequestAndCanBeUndone() {
        val idle = ClubState.OPEN
        assertEquals(idle, idle.complete())
        assertEquals(ClubState.JOINING, idle.join())
        val active = idle.join().complete()
        assertEquals(ClubState.JOINED, active)
        assertEquals(idle, active.leave())
        assertEquals(active, active.leave().join().complete())
    }

    @Test
    fun repeatedAndLateTransitionsHaveNoEffect() {
        val joining = ClubState.OPEN.join()
        assertEquals(joining, joining.join())
        val active = joining.complete()
        assertEquals(active, active.join())
        assertEquals(active, active.complete())
        assertEquals(ClubState.OPEN, joining.leave().complete())
        assertEquals(ClubState.OPEN, active.leave().complete())
    }
}
