package dev.tribe.app.play

import android.app.Application
import android.view.accessibility.AccessibilityManager
import androidx.test.core.app.ApplicationProvider
import dev.tribe.app.net.Network
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
class AutoplayTest {
    private val server = DramaServer(Told("d1", episodes = 200, free = 200))
    private val waits: (TestPhone) -> After.Waits = { it.after as After.Waits }

    @Test
    fun withoutATouchPlayStopsAfterThirtyMinutesOnMobileDataAndFourHoursOnWifi() {
        for ((line, minutes) in listOf(Network.METERED to 30, Network.OPEN to 240)) {
            val phone = TestPhone(server.http, lengthMs = 5 * 60_000, name = "$line")
            phone.line(line)
            phone.graph.autoplay.touch()
            phone.open("d1", 1)
            val ends = minutes / 5
            repeat(ends - 1) { pass(300, step = 5) }
            assertEquals("d1 $ends PLAYING", phone.now)
            pass(299)
            assertEquals("one second is left on $line", null, phone.after)
            pass(1)
            assertTrue("$minutes:00 on $line", waits(phone).alone)
            assertEquals("d1 $ends ENDED", phone.now)
            // One touch: the card goes on, and the count begins again.
            phone.graph.autoplay.touch()
            phone.does { phone.follows.forward() }
            repeat(ends - 1) { pass(300, step = 5) }
            assertEquals("d1 ${2 * ends} PLAYING", phone.now)
            pass(300, step = 5)
            assertTrue(waits(phone).alone)
            assertEquals((1..2 * ends).toList(), phone.played)
        }
    }

    @Test
    fun theLineOfTheEndDecidesHowLongPlayGoesOnAlone() {
        val phone = TestPhone(server.http, lengthMs = 20 * 60_000)
        phone.graph.autoplay.touch()
        phone.open("d1", 1)
        pass(20 * 60, step = 5)
        assertEquals("d1 2 PLAYING", phone.now)
        phone.line(Network.METERED)
        pass(20 * 60, step = 5)
        assertTrue("40 minutes, now on mobile data", waits(phone).alone)
    }

    @Test
    fun withAutoplayOffTheEndWaitsAndTheChoiceSurvivesARestart() {
        val before = TestPhone(server.http)
        before.does { before.graph.autoplay.choose(false) }
        val phone = TestPhone(server.http)
        phone.open("d1", 1)
        pass(90 + 60)
        assertEquals("nothing starts in a minute", listOf(1), phone.played)
        with(waits(phone)) {
            assertEquals(2, next.number)
            assertEquals("Title 2", title)
            assertFalse(alone)
        }
        phone.does { phone.follows.forward() }
        assertEquals("one tap goes on", "d1 2 PLAYING", phone.now)
        phone.does { phone.graph.autoplay.choose(true) }
        pass(90)
        assertEquals("d1 3 PLAYING", phone.now)
    }

    @Test
    fun whileAScreenReaderSpeaksNothingStartsByItself() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        shadowOf(app.getSystemService(AccessibilityManager::class.java)).setTouchExplorationEnabled(true)
        val phone = TestPhone(server.http)
        phone.open("d1", 1)
        pass(90 + 60)
        assertEquals(listOf(1), phone.played)
        assertEquals(2, waits(phone).next.number)
    }
}
