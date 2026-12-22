package dev.tribe.app.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FileNamesTest {
    @Test
    fun `VD-821-05 numbers are read from the names that people give, in English, in Hindi and with Hindi digits`() {
        val names = mapOf(
            "ep1.mp4" to 1, "EP 01.mp4" to 1, "Episode 01.mp4" to 1, "episode_12.mov" to 12, "E10 final.mp4" to 10,
            "e7.mp4" to 7, "Ep-33.mp4" to 33, "ep#5.mp4" to 5, "Ep.60.mp4" to 60, "epi 4.mp4" to 4, "Episode (9).mp4" to 9,
            "07.mp4" to 7, "7.mp4" to 7, "007.mp4" to 7, "12 - Wapsi.mp4" to 12, "Wapsi 12.mp4" to 12, "Wapsi_ep12.mp4" to 12,
            "part 3.mp4" to 3, "Part-14 v2.mp4" to 14, "5th episode.mp4" to 5, "3 of 60.mp4" to 3, "ep3of60.mp4" to 3,
            "ep08 1080p.mp4" to 8, "ep08_1080x1920_30fps.mp4" to 8, "ep08 h.264 4K.mp4" to 8, "ep21 (1).mp4" to 21,
            "2026-12-01 ep4.mp4" to 4, "ep4_20261201.mp4" to 4, "20261201 ep4.mp4" to 4, "01.12.2026 episode 4.mp4" to 4, "Kadi 6.mp4" to 6,
            "एपिसोड 5.mp4" to 5, "एपिसोड ५.mp4" to 5, "भाग ७.mp4" to 7, "कड़ी १२.mp4" to 12, "५वां भाग.mp4" to 5,
            "वापसी ४२.mp4" to 42, "ep100.mp4" to 100, "ep 500.mp4" to 500, "EPISODE-45-FINAL.MP4" to 45,
        )
        for ((name, number) in names) assertEquals(name, number, readFileName(name).number)
    }

    @Test
    fun `VD-821-05 season and episode are told apart, and the title is what stands behind the number`() {
        assertEquals(FileName(3, 2), readFileName("S2E03.mp4"))
        assertEquals(FileName(3, 2), readFileName("season 2 episode 3.mp4"))
        assertEquals(FileName(3, 2), readFileName("सीज़न २ एपिसोड ३.mp4"))
        assertEquals(FileName(2, 1), readFileName("1-2.mp4"))
        assertEquals(FileName(2, 1), readFileName("1x02.mp4"))
        assertEquals(FileName(7, title = "Raat ki baat"), readFileName("ep07 - Raat ki baat.mp4"))
        assertEquals(FileName(7, title = "घर वापसी"), readFileName("एपिसोड_7_घर_वापसी_final.mp4"))
        assertEquals(FileName(5, title = "2 dil"), readFileName("ep5 2 dil.mp4"))
        assertEquals(120, readFileName("ep5 ${"a".repeat(300)}.mp4").title.length)
    }

    @Test
    fun `VD-821-05 a name with no number, with two or with half a one is never guessed`() {
        for (none in listOf("final.mp4", "wapsi.mp4", "VID_20261201_203015.mp4", "IMG_0012.MOV", "PXL_20261201_1.mp4",
            "WhatsApp Video 2026-12-01 at 20.30.15.mp4", "1000000033.mp4", ".mp4", "")) {
            assertEquals(none, FileName(null), readFileName(none))
        }
        for (two in listOf("ep12-13.mp4", "ep 1 & 2.mp4", "ep3 part 2.mp4", "do dil 2 aur 7.mp4", "ep7a.mp4", "ep 3.5.mp4",
            "ep0.mp4", "ep501.mp4", "ep 1 to 5.mp4", "एपिसोड 1 और 2.mp4")) {
            assertEquals(two, FileName(null, doubtful = true), readFileName(two))
        }
    }

    @Test
    fun `VD-821-05 any name at all is read without a fault`() {
        val letters = "ep 0१9-._()[]xsSe#&में से".toList()
        val chance = kotlin.random.Random(3)
        repeat(3000) {
            val name = String(CharArray(chance.nextInt(30)) { letters.random(chance) })
            val read = readFileName(name)
            assertTrue(name, read.number == null || read.number in 1..MOST_EPISODES)
        }
    }
}
