package dev.tribe.app.shell

import java.io.IOException
import java.security.GeneralSecurityException
import java.security.ProviderException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** Use on the SessionRoutes UI thread. Only the serialized disk operations leave it. */
internal class QueryCache(
    private val files: QueryFiles?,
    private val nowMillis: () -> Long,
    private val current: () -> SessionRoutes.Session?,
) {
    class Ticket(val session: SessionRoutes.Session, val landing: Landing, val started: Long) {
        internal var claimed = false
    }

    private val disk = Mutex()
    private var enabled = true
    private val pending = mutableMapOf<Landing, Ticket>()

    fun begin(tag: SessionRoutes.Session, landing: Landing): Ticket? {
        if (tag !== current()) return null
        return Ticket(tag, landing, nowMillis()).also { pending[landing] = it }
    }

    private fun latest(ticket: Ticket) =
        ticket.session === current() && pending[ticket.landing] === ticket

    suspend fun read(tag: SessionRoutes.Session, landing: Landing): String? {
        if (!tag.personal) return null
        fun readable() = tag === current() && landing !in pending
        val entry = access(landing, ::readable) { it.read(tag, landing, nowMillis) } ?: return null
        // The caller can resume long after the IO dispatcher finished.
        return entry.text.takeIf { readable() && nowMillis() < entry.expires }
    }

    /** Only a public projection is eligible for storage. Consume even a denial once. */
    suspend fun <T> publish(
        ticket: Ticket,
        state: ScreenState<T>,
        publicSummary: String? = null,
        cacheControl: String? = null,
        ages: List<String> = emptyList(),
        render: (ScreenState<T>) -> Unit,
    ): Boolean {
        if (ticket.claimed || !latest(ticket)) return false
        ticket.claimed = true
        val tag = ticket.session
        val landing = ticket.landing
        if (tag.personal) {
            val expires = deadline(ticket.started, cacheControl, ages)
            val text = publicSummary?.takeIf { it.length in 1..2048 && state is ScreenState.Ready }
            access(landing, { latest(ticket) }) { storage ->
                if (text == null || expires == null || nowMillis() !in ticket.started until expires) {
                    storage.remove(landing)
                } else {
                    storage.save(tag, landing, text, expires)
                }
            }
        }
        if (!latest(ticket)) return false
        pending.remove(landing)
        render(state)
        return true
    }

    internal suspend fun clear() {
        pending.clear()
        val storage = files ?: return
        withContext(NonCancellable) {
            disk.withLock { enabled = withContext(Dispatchers.IO) { storage.clear() } }
        }
    }

    private suspend fun <T> access(landing: Landing, allowed: () -> Boolean, block: (QueryFiles) -> T): T? =
        disk.withLock {
            if (!enabled || files == null || !allowed()) return@withLock null
            try {
                withContext(Dispatchers.IO) { block(files) }
            } catch (failure: Exception) {
                if (failure !is GeneralSecurityException && failure !is IOException &&
                    failure !is ProviderException && failure !is SecurityException
                ) throw failure
                enabled = withContext(NonCancellable + Dispatchers.IO) { files.evict(landing) }
                null
            }
        }

    private companion object {
        val lifetime = Regex("""public[ \t]*,[ \t]*max-age=([1-9][0-9]{0,4})""", RegexOption.IGNORE_CASE)

        // Reserve the whole request delay. The HTTP caller must pass every Age field.
        fun deadline(start: Long, policy: String?, ages: List<String>): Long? {
            val directive = policy?.trim(' ', '\t') ?: return null
            if (directive.any { it.code > 127 }) return null
            val seconds = lifetime.matchEntire(directive)?.groupValues?.get(1)?.toInt() ?: return null
            val raw = if (ages.isEmpty()) "0" else ages.singleOrNull()?.trim(' ', '\t') ?: return null
            if (raw.any { it !in '0'..'9' }) return null
            val age = raw.toIntOrNull() ?: return null
            if (age >= seconds) return null
            val remaining = (seconds - age) * 1000L
            if (start !in 0L..(Long.MAX_VALUE - remaining)) return null
            return start + remaining
        }
    }
}
