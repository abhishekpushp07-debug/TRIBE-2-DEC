package dev.tribe.app.shell

import kotlinx.coroutines.CancellationException

/** Only for optional display preferences and connectivity hints. Never for credentials. */
internal inline fun <T> displayOption(load: () -> T): T? = try {
    load()
} catch (cancelled: CancellationException) {
    throw cancelled
} catch (_: RuntimeException) {
    null
}
