package dev.tribe.app.play

import dev.tribe.contracts.GetPublicDramaOrder
import java.time.Instant

/** What comes after an episode. */
internal sealed interface Next {
    /** The next number that is out. [open]: this viewer may play it. [away]: the numbers passed over, to be named. */
    data class Episode(val number: Int, val open: Boolean, val away: List<Int>) : Next

    /** Nothing more is out, and the next episode comes at this moment. */
    data class Soon(val at: Instant) : Next

    data object End : Next
}

/**
 * The phone's copy of the server's rule; both hold to the examples in packages/policy/test/next.json. The order comes with
 * the page of the drama, so nobody is asked. [opened] knows the numbers behind the wall that this viewer may play.
 */
internal fun GetPublicDramaOrder.next(after: Int, opened: (Int) -> Boolean): Next {
    val run = released.find { it.last() > after }
        ?: return nextAt?.millis?.let { Next.Soon(Instant.ofEpochMilli(it)) } ?: Next.End
    val number = maxOf(run.first().toInt(), after + 1)
    return Next.Episode(number, open = number <= free || opened(number), away = (after + 1..<number).toList())
}

/** The episode before this one that is out; null at the first. */
internal fun GetPublicDramaOrder.previous(before: Int): Int? =
    released.findLast { it.first() < before }?.let { minOf(it.last().toInt(), before - 1) }
