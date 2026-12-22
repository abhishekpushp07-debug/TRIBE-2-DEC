package dev.tribe.app.shell

import java.util.UUID
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** Only local landing IDs. A link cannot carry private content or authorize an action. */
internal enum class Landing(val id: String) {
    LIBRARY("library"),
    STUDIO("studio"),
    ACCOUNT_NOTICES("account_notices"),
}

/** The UI thread owns this state. Pass elapsedRealtime for the monotonic clock. */
internal class SessionRoutes(
    files: QueryFiles? = null,
    draftFiles: DraftFiles? = null,
    private val forgetLogin: suspend () -> Unit = {},
    private val nowMillis: () -> Long,
) {
    class Session(val accountId: String, val generation: Long, val personal: Boolean) {
        internal var canRecoverDrafts = true
        internal val activation: String = UUID.randomUUID().toString()
    }

    class Request(val session: Session, val landing: Landing)

    sealed interface Notice {
        data object Neutral : Notice
        class Check(val request: Request) : Notice
    }

    @Volatile
    var session: Session? = null
        private set

    private val cleanup = Mutex()
    val drafts = DraftStore(draftFiles) { session }
    val work = SessionWork { session }
    val uploads = DraftUploads(drafts, work)
    val queries = QueryCache(files, nowMillis) { session }

    private var generation = 0L
    private var waiting: Landing? = null
    private var queuedAt = 0L
    private var active: Request? = null

    suspend fun signIn(
        accountId: String,
        personal: Boolean = false,
        verify: suspend () -> String?,
    ): Request? {
        require(accountId.isNotBlank())
        val expected = reset(keepLink = true)
        if (generation != expected) return null
        var verified = false
        try {
            currentCoroutineContext().ensureActive()
            val identity = verify()
            currentCoroutineContext().ensureActive()
            verified = generation == expected && identity == accountId
            if (!verified) return null
        } finally {
            if (!verified && generation == expected) waiting = null
        }
        val next = waiting
        val age = nowMillis() - queuedAt
        waiting = null
        session = Session(accountId, generation, personal)
        return if (next != null && age in 0L until 60_000L) request(next.id) else null
    }

    suspend fun signOut() {
        val expected = reset()
        if (generation == expected) waiting = null
    }

    private suspend fun reset(keepLink: Boolean = false): Long? {
        val next = ++generation
        session = null
        active = null
        work.revoke()
        if (!keepLink) waiting = null
        var safe = false
        try {
            withContext(NonCancellable) {
                cleanup.withLock {
                    try {
                        forgetLogin()
                    } finally {
                        val cleared = drafts.clear()
                        queries.clear()
                        if (!cleared && generation == next) waiting = null
                        safe = cleared
                    }
                }
            }
        } catch (failure: Exception) {
            if (generation == next) waiting = null
            throw failure
        }
        return next.takeIf { safe }
    }

    fun isCurrent(captured: Session): Boolean = captured === session

    private fun discardNavigation() {
        active = null
        waiting = null
    }

    /** Never turn a stale tap into a link for the next person to sign in. */
    fun notification(delivered: Session?, fields: Map<String, String>): Notice {
        discardNavigation()
        if (delivered == null || !isCurrent(delivered)) return Notice.Neutral
        if (fields.size != 2 || fields["account"] != delivered.accountId) return Notice.Neutral
        val target = fields["route"] ?: return Notice.Neutral
        return request(target)?.let { Notice.Check(it) } ?: Notice.Neutral
    }

    /** An unrecognized tap must not let the previous destination open later. */
    fun request(id: String): Request? {
        discardNavigation()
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
