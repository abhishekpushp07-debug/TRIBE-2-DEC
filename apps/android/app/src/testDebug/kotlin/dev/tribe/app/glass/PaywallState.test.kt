package dev.tribe.app.glass

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PaywallStateTest {
    @Test
    fun onlyTheThumbStartsADragWithEnoughRoomToSlide() {
        for (x in listOf(-1f, 49f, 200f, Float.NaN)) {
            assertNull(ConfirmationSlide.start(x, 240f, 48f))
        }
        assertNull(ConfirmationSlide.start(20f, 48f, 48f))
        assertNull(ConfirmationSlide.start(20f, 49f, 48f))
    }

    @Test
    fun reachTheEndFromTheActualGrabPointAndReleaseThere() {
        for (x in listOf(1f, 24f, 47f)) {
            val slide = requireNotNull(ConfirmationSlide.start(x, 240f, 48f))
            assertEquals(0f, slide.progress(x - 5f), 0f)
            assertEquals(0.5f, slide.progress(x + 96f), 0f)
            assertFalse(slide.finished(x + 191f))
            assertTrue(slide.finished(x + 192f))
            assertEquals(1f, slide.progress(300f), 0f)
            assertFalse(slide.finished(x + 100f))
            assertFalse(slide.finished(Float.NaN))
        }
    }

    @Test
    fun aNewGestureCannotResumeACancelledOne() {
        val old = requireNotNull(ConfirmationSlide.start(24f, 240f, 48f))
        assertEquals(1f, old.progress(216f), 0f)
        assertNull(ConfirmationSlide.start(216f, 240f, 48f))
        val next = requireNotNull(ConfirmationSlide.start(24f, 240f, 48f))
        assertFalse(next.finished(24f))
        assertFalse(next.finished(100f))
    }

    @Test
    fun confirmationIsLocalAndReversible() {
        val done = PaywallState.READY.confirm()
        assertEquals(PaywallState.CONFIRMED, done)
        assertEquals(done, done.confirm())
        assertEquals(PaywallState.READY, done.reset())
    }
}
