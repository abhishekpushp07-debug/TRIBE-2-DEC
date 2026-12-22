package dev.tribe.app.glass

import org.junit.Assert.assertEquals
import org.junit.Test

class MiniSwipeTest {
    @Test
    fun requiresHorizontalIntentAndFortyPercentOnRelease() {
        for (sign in listOf(-1f, 1f)) {
            val tap = MiniSwipe.TAP.move(8f * sign, 0f, 300, 64, 8f)
            assertEquals(MiniSwipe.TAP, tap)
            val short = tap.move(119f * sign, 0f, 300, 64, 8f)
            assertEquals(MiniSwipe.DRAG, short)
            val ready = short.move(120f * sign, 6f, 300, 64, 8f)
            assertEquals(MiniSwipe.READY, ready)
            assertEquals(MiniSwipe.DRAG, ready.move(0f, 0f, 300, 64, 8f))
            assertEquals(MiniSwipe.DRAG, short.move(120f * sign, 0f, 400, 64, 8f))
        }
    }

    @Test
    fun verticalOrInvalidMovementCannotBecomeADismissal() {
        val vertical = MiniSwipe.TAP.move(6f, 7f, 300, 64, 8f)
        assertEquals(MiniSwipe.CANCELLED, vertical)
        assertEquals(MiniSwipe.CANCELLED, vertical.move(200f, 0f, 300, 64, 8f))
        assertEquals(MiniSwipe.CANCELLED, MiniSwipe.READY.move(200f, -33f, 300, 64, 8f))
        assertEquals(MiniSwipe.CANCELLED, MiniSwipe.TAP.move(Float.NaN, 0f, 300, 64, 8f))
        assertEquals(MiniSwipe.CANCELLED, MiniSwipe.TAP.move(150f, 0f, 0, 64, 8f))
    }
}
