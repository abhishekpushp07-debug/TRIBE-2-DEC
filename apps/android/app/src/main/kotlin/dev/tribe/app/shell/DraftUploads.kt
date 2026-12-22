package dev.tribe.app.shell

import java.io.IOException

internal enum class Upload { IDLE, BUSY, WAITING, STALE, DENIED, SENT }

/** One foreground attempt. P012 supplies authorization and the whole-draft PUT.
 * A missing response means retry later. Only an explicit denial withdraws an intent. */
internal class DraftUploads(private val drafts: DraftStore, private val work: SessionWork) {
    private val running = mutableSetOf<SessionRoutes.Session>()

    suspend fun resumeOne(
        tag: SessionRoutes.Session,
        online: () -> Boolean,
        authorize: suspend (Draft) -> Boolean?,
        put: suspend (Draft) -> String?,
    ): Upload = work.run(tag) {
        if (!running.add(tag)) return@run Upload.BUSY
        var attempted: Draft? = null
        try {
            val draft = drafts.next(tag) ?: return@run Upload.IDLE
            if (!online()) return@run Upload.WAITING
            attempted = draft
            val allowed = authorize(draft) ?: return@run Upload.WAITING
            if (drafts.get(tag, draft.id) !== draft) return@run Upload.STALE
            if (allowed && !online()) return@run Upload.WAITING
            val match = if (allowed) {
                put(draft)?.takeIf(::validVersion) ?: return@run Upload.WAITING
            } else draft.ifMatch
            when {
                drafts.settle(tag, draft, match) == Saved.STALE -> Upload.STALE
                allowed -> Upload.SENT
                else -> Upload.DENIED
            }
        } catch (_: IOException) {
            Upload.WAITING
        } finally {
            running.remove(tag)
            attempted?.let { drafts.retryLast(tag, it) }
        }
    } ?: Upload.STALE
}
