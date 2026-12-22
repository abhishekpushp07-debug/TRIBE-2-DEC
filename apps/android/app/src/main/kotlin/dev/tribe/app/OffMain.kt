package dev.tribe.app

import androidx.annotation.VisibleForTesting
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers

/** Where work runs that would hold up the screen: disk, database, pictures, the key store. */
internal object OffMain {
    /** A test does this work where it stands, so that it never waits for another thread. */
    @VisibleForTesting
    var inline = false

    /** At most [lanes] pieces of work at the same time; with one lane they also keep their order. */
    fun lanes(lanes: Int): CoroutineDispatcher =
        if (inline) Dispatchers.Unconfined else Dispatchers.IO.limitedParallelism(lanes)
}
