package dev.tribe.app.glass

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LessonTest {
    @Test
    fun practiceCanCloseWithoutCredit() {
        val start = Lesson()
        assertEquals(2, start.completed)
        assertEquals(5, start.total)
        assertEquals(start, start.finish())
        assertEquals(start, start.start().close())
        assertEquals(start, start.undo())
        assertTrue(start.start().practicing)
        assertEquals(start.start(), start.start().start())
    }

    @Test
    fun creditIsBoundedAndReversible() {
        val start = Lesson()
        val one = start.start().finish()
        assertEquals(3, one.completed)
        assertFalse(one.practicing)
        assertEquals(one, one.finish())
        assertEquals(start, one.undo())
        val last = one.start().finish().start().finish()
        assertEquals(5, last.completed)
        assertTrue(last.done)
        assertEquals(last, last.start().finish())
        assertEquals(4, last.undo().completed)
        assertEquals(start, last.reset())
    }
}
