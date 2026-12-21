package dev.tribe.app.shell

import java.util.UUID

/** Only local landing IDs. A link cannot carry private content or authorize an action. */
internal enum class Landing(val id: String) {
    LIBRARY("library"),
    STUDIO("studio"),
    ACCOUNT_NOTICES("account_notices"),
}

/** The UI thread owns this state. Pass elapsedRealtime for the monotonic clock. */
internal class SessionRoutes(files: QueryFiles? = null, private val nowMillis: () -> Long) {
    class Session(val accountId: String, val generation: Long, val personal: Boolean) {
        internal val activation: String = UUID.randomUUID().toString()
    }

    class Request(val session: Session, val landing: Landing)

    @Volatile
    var session: Session? = null
        private set

    val queries = QueryCache(files, nowMillis) { session }

    private var generation = 0L
    private var waiting: Landing? = null
    private var queuedAt = 0L
    private var active: Request? = null

    suspend fun signIn(accountId: String, personal: Boolean = false): Request? {
        require(accountId.isNotBlank())
        val deferred = waiting
        val started = queuedAt
        val expected = reset()
        if (generation != expected) return null
        val next = waiting ?: deferred
        val age = nowMillis() - (if (waiting == null) started else queuedAt)
        waiting = null
        session = Session(accountId, generation, personal)
        return if (next != null && age in 0L until 60_000L) request(next.id) else null
    }

    suspend fun signOut() {
        val expected = reset()
        if (generation == expected) waiting = null
    }

    private suspend fun reset(): Long {
        val next = ++generation
        session = null
        active = null
        waiting = null
        queries.clear()
        return next
    }

    fun isCurrent(captured: Session): Boolean = captured === session

    fun request(id: String): Request? {
        val target = Landing.entries.firstOrNull { it.id == id } ?: return null
        val current = session
        if (current == null) {
            waiting = target
            queuedAt = nowMillis()
            return null
        }
        return Request(current, target).also { active = it }
    }

    /** Only the latest eligibility response may navigate. A denial consumes it too. */
    fun complete(request: Request, allowed: Boolean): Landing? {
        if (request !== active || !isCurrent(request.session)) return null
        active = null
        return request.landing.takeIf { allowed }
    }
}
