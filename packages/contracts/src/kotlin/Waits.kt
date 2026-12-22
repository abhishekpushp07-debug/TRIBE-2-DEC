package dev.tribe.contracts

import kotlin.random.Random

private const val REPEATS = 3
private const val FIRST_MS = 1000L
private const val SPREAD = 0.5
private const val LONGEST_ASKED_SECONDS = 30L

/**
 * How long a call waits before it is sent again: 1, 2, then 4 seconds, each up to half longer by chance, so that a
 * crowd does not come back in one moment. The server's Retry-After counts when it is longer.
 */
class Waits(private val chance: () -> Double = Random.Default::nextDouble) {
    /** Null when the call is not sent again: the repeats are used up, or the server asks for more than half a minute. */
    internal fun millis(repeats: Int, askedSeconds: Long?): Long? {
        val asked = askedSeconds ?: 0
        if (repeats >= REPEATS || asked > LONGEST_ASKED_SECONDS) return null
        val wait = maxOf(FIRST_MS shl repeats, asked * 1000)
        return wait + (wait * SPREAD * chance()).toLong()
    }
}
