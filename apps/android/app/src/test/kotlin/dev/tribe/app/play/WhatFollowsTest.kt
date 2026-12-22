package dev.tribe.app.play

import dev.tribe.app.Address
import dev.tribe.app.GoneReason
import dev.tribe.app.LockedReason
import dev.tribe.app.Open
import dev.tribe.app.PlayItem
import dev.tribe.app.Target
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class WhatFollowsTest {
    private val drama = Told("d1", episodes = 8)
    private val server = DramaServer(drama, Told("d2", 6), Told("d3", 6), Told("d4", 6))
        .apply { related = listOf("d2", "d3", "d4") }
    private val phone = TestPhone(server.http)

    @Test
    fun fiveEpisodesGoOnFromTheDramaPageWithoutACallToTheApi() {
        phone.open("d1", 1)
        assertEquals(listOf("public/dramas/d1"), server.asked())
        pass(5 * 90 - 1)
        assertEquals("d1 5 PLAYING", phone.now)
        assertEquals((1..5).toList(), phone.played)
        // The page lies at the edge. It is read once more before each end, because an episode can be held meanwhile.
        assertEquals(List(6) { "public/dramas/d1" }, server.asked())
        pass(1)
        assertEquals("the wall comes by itself", "d1 6 SHUT", phone.now)
        assertNull(phone.after)
    }

    @Test
    fun elevenThousandEndsASecondAskTheApiNothingHereAHundredthOfThem() {
        val edge = Edge(server.http)
        val phones = List(111) { TestPhone(edge, name = "$it") }
        phones.forEach { it.owner.open(Target("d1", 1)) }
        settle()
        pass(4 * 90 + 1)
        assertTrue(phones.all { it.played == (1..5).toList() })
        assertEquals("nothing but the page of the drama", setOf("public/dramas/d1"), server.asked().toSet())
        assertTrue("the edge asks for itself, once in 30 s: ${edge.fills}", edge.fills <= 361 / 30 + 1)
        println("== ${4 * phones.size} ends, ${phones.size} in a second: 0 calls, ${edge.reads} reads at the edge")
    }

    @Test
    fun aGrantTakenBackBeforeTheNextEpisodeShowsTheReasonAndNoPictureOfIt() {
        val yes = Open.Yes("p/d1/k8/master.m3u8", Address("https://edge.test/p/d1/k8/", "", Instant.MAX))
        phone.grant = { yes }
        phone.owner.open(PlayItem("d1", "d1-e7", 7, yes))
        settle()
        pass(5)
        assertEquals("8 stands ready like a free one", "d1-e8", phone.follows.next.value?.episode)
        phone.grant = { Open.Locked(LockedReason.TAKEN_BACK) }
        pass(85)
        assertEquals("d1 8 SHUT", phone.now)
        assertEquals(Open.Locked(LockedReason.TAKEN_BACK), phone.owner.state.value.item?.open)
        assertEquals("7 went to its end, and nothing of 8 was seen", listOf(7), phone.played)
    }

    @Test
    fun aHeldEpisodeIsNamedAndOneTapPlaysTheOneAfterIt() {
        drama.gone += 3
        phone.open("d1", 2)
        pass(90)
        val card = phone.after as After.Waits
        assertEquals("d1 2 ENDED", phone.now)
        assertEquals(4, card.next.number)
        assertEquals("Title 4", card.title)
        assertEquals(listOf("Episode 3 is not available"), card.away.map { it.en })
        assertEquals(listOf("एपिसोड 3 उपलब्ध नहीं है"), card.away.map { it.hi })
        phone.does { phone.follows.forward() }
        assertEquals("d1 4 PLAYING", phone.now)
        assertNull(phone.after)
        pass(180)
        assertEquals("the wall has not moved", "d1 6 SHUT", phone.now)
        assertEquals(listOf(2, 4, 5), phone.played)
    }

    @Test
    fun aNumberThatNeverCameOutIsPassedWithoutAWord() {
        drama.never += 3
        phone.open("d1", 2)
        pass(90)
        assertEquals("d1 4 PLAYING", phone.now)
    }

    @Test
    fun aRemovedEpisodeStopsWithWhateverIsLoadedAndTheReadyOneNeverStarts() {
        phone.open("d1", 2)
        pass(20)
        assertEquals("d1-e3", phone.follows.next.value?.episode)
        val before = server.asked().size
        phone.follows.stop(listOf("d1-e2"))
        settle()
        assertEquals("d1 2 SHUT", phone.now)
        assertEquals(Open.Gone(GoneReason.UNAVAILABLE), phone.owner.state.value.item?.open)
        assertFalse(phone.player.isPlaying)
        assertNull(phone.follows.next.value)
        pass(120)
        assertEquals("nothing starts by itself after it", listOf(2), phone.played)
        assertEquals("and nobody asks anything for it", before, server.asked().size)
        phone.follows.stop(listOf("d1-e7"))
        phone.open("d1", 1)
        phone.follows.stop(listOf("d1-e2"))
        settle()
        assertEquals("another one plays on", "d1 1 PLAYING", phone.now)
    }

    @Test
    fun aDramaThatIsGoneStopsAtTheNextLook() {
        phone.open("d1", 2)
        server.dramas -= "d1"
        pass(84)
        assertEquals("d1 2 SHUT", phone.now)
        assertEquals(Open.Gone(GoneReason.RULES), phone.owner.state.value.item?.open)
    }

    @Test
    fun fiftyTurnsEachWayKeepTheOrderAndTheFirstEpisodeHasNoneBeforeIt() {
        val long = Told("long", episodes = 120, free = 120)
        server.dramas += "long" to long
        phone.open("long", 40)
        repeat(50) { phone.does { phone.follows.forward() } }
        assertEquals("long 90 PLAYING", phone.now)
        repeat(50) { assertTrue(phone.does { phone.follows.back() }) }
        assertEquals("the cards come fifty at a time", (40..90) + (89 downTo 40), phone.played)
        phone.open("long", 1)
        assertFalse("there is none before the first", phone.does { phone.follows.back() })
        assertEquals("long 1 PLAYING", phone.now)
    }

    @Test
    fun aTurnNeverPassesTheAgeStep() {
        drama.adult = true
        phone.open("d1", 1)
        assertEquals(Open.AgeStep, phone.owner.state.value.item?.open)
        phone.does { phone.follows.forward() }
        assertEquals("d1 2 SHUT", phone.now)
        assertEquals(Open.AgeStep, phone.owner.state.value.item?.open)
        assertEquals(emptyList<Int>(), phone.played)
    }
}
