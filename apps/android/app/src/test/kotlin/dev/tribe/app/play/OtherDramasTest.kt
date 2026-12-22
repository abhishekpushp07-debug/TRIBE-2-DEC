package dev.tribe.app.play

import dev.tribe.app.net.Network
import dev.tribe.app.net.Wish
import java.time.Instant
import kotlinx.coroutines.flow.first
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class OtherDramasTest {
    private val names = (1..20).map { "r$it" }
    private val drama = Told("d1", episodes = 2)
    private val server = DramaServer(drama, *names.map { Told(it, 6) }.toTypedArray()).apply { related = names }
    private val phone = TestPhone(server.http)
    private val others get() = phone.does { (phone.after as After.End).others.first() }.map { it.id }

    /** The phone is in flight mode by [line] when the list is read. */
    private fun left(line: Network): List<String> {
        phone.line(line)
        return phone.does { phone.graph.others.beside("d1", null).first() }.map { it.id }
    }

    @Test
    fun tenGoodDramasAreLeftWhenEightOfTwentyAreHiddenOrFinishedAlsoInFlightMode() {
        server.dramas.getValue("r7").channel = "c-r6"
        phone.does {
            for (id in listOf("r1", "r3", "r5")) phone.graph.wishes.want(Wish.HIDE_DRAMA, id, true)
            phone.graph.wishes.want(Wish.HIDE_CHANNEL, "c-r6", true)
            for (id in listOf("r9", "r11", "r20")) phone.graph.others.finished(id)
            // A hide that was taken back hides nothing.
            phone.graph.wishes.want(Wish.HIDE_DRAMA, "r2", true)
            phone.graph.wishes.want(Wish.HIDE_DRAMA, "r2", false)
        }
        val good = listOf(2, 4, 8, 10, 12, 13, 14, 15, 16, 17, 18, 19).map { "r$it" }
        assertEquals(good, left(Network.OPEN))
        pass(3_600, step = 60)
        assertEquals("an hour later without a line it is the last copy", good, left(Network.NONE))
        assertTrue(good.size >= 10)
    }

    @Test
    fun aFinishedPickGivesItsPlaceToTheThirdDramaWithoutACallAtTheEnd() {
        drama.pick = "back"
        server.dramas += "back" to Told("back", 2).apply { pick = "d1" }
        server.related = listOf("back", "r1", "r2")
        phone.open("d1", 2)
        pass(90)
        assertEquals("the creator's own choice is first", listOf("back", "r1", "r2"), others)
        phone.open("back", 1)
        pass(180 - 1)
        val before = server.http.asked.size
        pass(1)
        assertEquals("both point to each other and both are finished", listOf("r1", "r2"), others)
        assertEquals("the end of an episode asks nobody", before, server.http.asked.size)
    }

    @Test
    fun aFinishedDramaIsWatchedAgainFromItsFirstEpisodeAndARunningOneFromThisOne() {
        phone.open("d1", 2)
        pass(90)
        val finished = phone.after as After.End
        assertEquals(1, finished.again.number)
        assertNull(finished.at)
        assertEquals(3, others.take(3).size)
        phone.owner.open(finished.again)
        settle()
        assertEquals("d1 1 PLAYING", phone.now)
        assertNull(phone.after)

        val saturday = Instant.parse("2026-12-26T14:30:00Z")
        with(drama) { completed = false; nextAt = saturday }
        pass(180)
        val running = phone.after as After.End
        assertEquals(2, running.again.number)
        assertEquals(saturday, running.at)
        assertEquals("d1 2 ENDED", phone.now)
        phone.does { phone.follows.back() }
        assertEquals("from the card back to its episode", "d1 2 PLAYING", phone.now)
    }
}
