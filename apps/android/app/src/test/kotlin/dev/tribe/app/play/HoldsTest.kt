package dev.tribe.app.play

import android.os.SystemClock
import dev.tribe.app.Target
import java.util.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class HoldsTest {
    /** Since when each number is out (true) or held (false). */
    private class Change(val number: Int, val out: Boolean, val at: Long)

    private val drama = Told("d1", episodes = 40, free = 40)
    private val server = DramaServer(drama, Told("d2", 6)).apply { related = listOf("d2") }
    private val changes = mutableListOf<Change>()

    private fun change(number: Int, out: Boolean) {
        if (out) drama.gone -= number else drama.gone += number
        changes += Change(number, out, SystemClock.elapsedRealtime())
    }

    /** What has been true of [number] at [at] for a whole minute; null when it changed within that minute. */
    private fun settled(number: Int, at: Long): Boolean? {
        val last = changes.lastOrNull { it.number == number && it.at <= at } ?: return true
        return last.out.takeIf { at - last.at > 60_000 }
    }

    @Test
    fun aHoldAndAReleaseReachTwoHundredPlayingPhonesWithinAMinute() {
        val chance = Random(409)
        val edge = Edge(server.http)
        val later = (31..40).toList()
        later.forEach { change(it, out = false) }
        pass(60)
        val phones = List(200) { TestPhone(edge, lengthMs = 60_000 + chance.nextInt(60_000).toLong(), name = "$it") }
        val times = List(100) { 10 + it * 9 }
        val held = ArrayDeque<Int>()
        for (second in 0 until 1_000) {
            if (second < 200) phones[second].owner.open(Target("d1", 1 + chance.nextInt(30)))
            val turn = times.indexOf(second)
            if (turn >= 0 && turn % 2 == 0) {
                val number = drama.out().filter { it > 1 }.let { it[chance.nextInt(it.size)] }
                change(number, out = false)
                held += number
            } else if (turn >= 0) {
                change(if (turn < 20) later[turn / 2] else held.removeFirst(), out = true)
            }
            pass(1)
            // A card that names a gap waits for a tap; here somebody taps it at once.
            phones.forEach { phone -> if (phone.after is After.Waits) phone.does { phone.follows.forward() } }
        }
        assertEquals("50 holds", 50, changes.drop(later.size).count { !it.out })
        assertEquals("and 50 releases", 50, changes.count { it.out })
        var starts = 0
        for (phone in phones) {
            for ((one, next) in phone.player.seen.zipWithNext()) {
                val (from, _) = one
                val (to, at) = next
                starts++
                val number = to.substringAfter("-e").toInt()
                assertTrue("$number was held for a minute and starts", settled(number, at) != false)
                val passed = from.substringAfter("-e").toInt() + 1 until number
                assertEquals("out for a minute and passed over", emptyList<Int>(), passed.filter { settled(it, at) == true })
            }
        }
        val reached = phones.flatMap { it.played }.toSet()
        assertEquals("every new episode was reached", later, later.filter { it in reached })
        println("== $starts starts on 200 phones, ${edge.reads} reads at the edge, ${edge.fills} of them went on to the API")
    }
}
