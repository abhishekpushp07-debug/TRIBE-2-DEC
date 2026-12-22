package dev.tribe.app.glass

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class UploadProgressTest {
    @Test
    fun pauseAndResumeKeepConfirmedBytes() {
        val first = UploadProgress(8_000_000).confirm(2_000_000)
        assertEquals(25, first.percent)
        val paused = first.pause()
        assertEquals(UploadStage.PAUSED, paused.stage)
        assertEquals(2_000_000L, paused.confirmed)
        assertEquals(paused, paused.confirm(4_000_000))
        assertEquals(first, paused.resume())
        val half = paused.resume().confirm(4_000_000)
        assertEquals(50, half.percent)
        for (offset in listOf(-1L, 2_000_000L, 4_000_000L, 8_000_001L)) {
            assertEquals(half, half.confirm(offset))
        }
    }

    @Test
    fun onlyTheLastByteCompletesTheUpload() {
        assertThrows(IllegalArgumentException::class.java) { UploadProgress(0) }
        assertThrows(IllegalArgumentException::class.java) { UploadProgress(8, 9) }
        val size = 10_000_000_000L
        val start = UploadProgress(size)
        assertEquals(0, start.percent)
        val last = start.confirm(size - 1)
        assertEquals(99, last.percent)
        assertEquals(UploadStage.ACTIVE, last.stage)
        val done = last.confirm(size)
        assertEquals(100, done.percent)
        assertEquals(UploadStage.COMPLETE, done.stage)
        assertEquals(done, done.pause())
    }
}
