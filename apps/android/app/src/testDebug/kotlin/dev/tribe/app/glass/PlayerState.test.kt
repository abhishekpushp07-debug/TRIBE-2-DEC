package dev.tribe.app.glass

import org.junit.Assert.assertEquals
import org.junit.Test

class PlayerStateTest {
    @Test
    fun startsPausedAtThirteenSecondsAndRestoresTheOriginalSetting() {
        val start = PlayerState()
        assertEquals(13, start.seconds)
        assertEquals(42, PlayerState.DURATION)
        assertEquals(Speed.NORMAL, start.speed)
        for (speed in Speed.entries) {
            val changed = start.copy(speed = speed).seek(3.6f)
            assertEquals(4, changed.seconds)
            assertEquals(speed, changed.speed)
            assertEquals(start, changed.copy(speed = Speed.NORMAL).seek(13f))
        }
    }

    @Test
    fun progressSemanticsRejectInvalidValuesAndClampToTheEpisode() {
        val start = PlayerState()
        assertEquals(start, start.seek(Float.NaN))
        assertEquals(start, start.seek(Float.POSITIVE_INFINITY))
        assertEquals(0, start.seek(-10f).seconds)
        assertEquals(42, start.seek(53f).seconds)
        for (second in 0..42) assertEquals(second, start.seek(second.toFloat()).seconds)
    }

    @Test
    fun pointerMapsTheDrawnTrackIncludingEndPadding() {
        val start = PlayerState()
        assertEquals(start, start.scrub(20f, 0f, 10f))
        assertEquals(start, start.scrub(20f, 20f, 10f))
        assertEquals(0, start.scrub(11f, 124f, 12f).seconds)
        assertEquals(21, start.scrub(62f, 124f, 12f).seconds)
        assertEquals(41, start.scrub(110f, 124f, 12f).seconds)
        assertEquals(42, start.scrub(180f, 124f, 12f).seconds)
    }
}
