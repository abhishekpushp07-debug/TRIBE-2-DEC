package dev.tribe.app.shell

/** Only local landing IDs. A link cannot carry private content or authorize an action. */
internal enum class Landing(val id: String) {
    LIBRARY("library"),
    STUDIO("studio"),
    ACCOUNT_NOTICES("account_notices"),
}

/** The UI thread owns this state. Pass elapsedRealtime for the monotonic clock. */
internal class SessionRoutes(private val nowMillis: () -> Long) {
    class Session(val accountId: String, val generation: Long)
    class Request(val session: Session, val landing: Landing)

    var session: Session? = null
        private set

    private var generation = 0L
    private var waiting: Landing? = null
    private var queuedAt = 0L
    private var active: Request? = null

    fun signIn(accountId: String): Request? {
        require(accountId.isNotBlank())
        val deferred = waiting
        val age = nowMillis() - queuedAt
        signOut()
        session = Session(accountId, generation)
        return if (deferred != null && age in 0L until 60_000L) request(deferred.id) else null
    }

    fun signOut() {
        generation++
        session = null
        active = null
        waiting = null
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
