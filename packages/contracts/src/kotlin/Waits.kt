package dev.tribe.contracts

import kotlin.random.Random

private const val REPEATS = 3
private const val FIRST_MS = 1000L
private const val SPREAD = 0.5

/**
 * How long a call waits before it is sent again: 1, 2, then 4 seconds, each up to half longer by chance, so that a crowd
 * does not come back in one moment. When the server names a time itself (Retry-After), the call ends at once and hands it
 * on: whoever asked decides what a person sees meanwhile and asks again later.
 */
class Waits(private val chance: () -> Double = Random.Default::nextDouble) {
    /** Null when the call is not sent again: the repeats are used up, or the server has named a time. */
    internal fun millis(repeats: Int, askedSeconds: Long?): Long? {
        if (repeats >= REPEATS || askedSeconds != null) return null
        val wait = FIRST_MS shl repeats
        return wait + (wait * SPREAD * chance()).toLong()
    }
}
