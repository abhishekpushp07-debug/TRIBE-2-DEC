package dev.tribe.app.play

import dev.tribe.app.Fault
import dev.tribe.app.GoneReason
import dev.tribe.app.Open
import dev.tribe.app.Target
import dev.tribe.app.kit.FakeHttp
import dev.tribe.app.kit.phone
import dev.tribe.app.watch.Place
import java.time.Instant
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The drama of `resources/answers/getPublicDrama.json`: eight episodes, five of them free. */
private const val DRAMA = "018f0000-0000-7000-8000-00000000000d"

@RunWith(RobolectricTestRunner::class)
class DoorTest {
    private val server = FakeHttp().apply { answers("getPublicDrama") }
    private val graph = phone(server)

    private fun find(target: Target) = runBlocking { graph.door.find(target) }

    private fun episode(number: Int? = null, second: Int? = null) =
        find(Target(DRAMA, number, second)) as Found.Episode

    private fun watched(number: Int, placeMs: Long, finished: Boolean) = runBlocking {
        graph.viewers.now().places.keep(Place(DRAMA, "e$number", number, placeMs, 95_000, finished))
    }

    @Test
    fun aTargetWithoutANumberOpensWhereThisViewerStands() {
        assertEquals("nothing watched yet", 1, episode().item.number)
        watched(3, 40_000, finished = false)
        assertEquals(3, episode().item.number)
        watched(3, 95_000, finished = true)
        assertEquals("the next one after the end", 4, episode().item.number)
    }

    @Test
    fun theAddressOfAFreeEpisodeIsReadFromTheAnswer() {
        val found = episode(2, second = 12)
        val open = found.item.open as Open.Yes
        assertEquals("p/$DRAMA/package2/master.m3u8", open.path)
        assertEquals("https://edge.test/${open.path}?signed=yes", open.address.file("master.m3u8"))
        assertEquals(Instant.parse("2099-01-01T00:00:00Z"), open.address.until)
        assertEquals("https://second.test/p/$DRAMA/package2/s0.m4s?signed=yes", open.address.spare?.file("s0.m4s"))
        assertEquals("आँगन की चाँदनी", found.item.face.title)
        assertEquals(12_000, found.placeMs)
    }

    @Test
    fun whatHasNoAddressIsLocked() = assertEquals(Open.Locked(), episode(6).item.open)

    @Test
    fun anEpisodeThatDoesNotExistAndADramaThatIsGoneSayWhy() {
        assertEquals(Fault.Gone(GoneReason.UNAVAILABLE), (find(Target(DRAMA, 99)) as Found.No).fault)
        server.answers("getPublicDrama.gone")
        assertEquals(Fault.Gone(GoneReason.RULES), (find(Target("d2", 1)) as Found.No).fault)
    }

    @Test
    fun theCopyOfThisPhoneIsEnoughWhileItLives() {
        episode(1)
        server.goOffline()
        val before = server.asked.size
        assertTrue(episode(2).item.open is Open.Yes)
        assertEquals(before, server.asked.size)
    }
}
