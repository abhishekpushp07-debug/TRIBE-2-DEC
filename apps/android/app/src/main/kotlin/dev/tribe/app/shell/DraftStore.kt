package dev.tribe.app.shell

import dev.tribe.app.OffMain
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

// A version is a header of the PUT and a column beside the text: no control letters, at most 64 KB in UTF-8.
internal fun validVersion(value: String): Boolean {
    var remaining = 65_535
    if (value.length > remaining || value.isBlank()) return false
    for (unit in value) {
        if (unit.isISOControl()) return false
        remaining -= when {
            unit.code <= 0x7f -> 1
            unit.code <= 0x7ff -> 2
            else -> 3
        }
        if (remaining < 0) return false
    }
    return true
}

internal class Draft(val id: UUID, val body: String, val ifMatch: String, val operation: UUID?) {
    init {
        require(validVersion(ifMatch))
    }
}

internal enum class Saved { DISK, MEMORY, STALE }

/** Where drafts outlive the process. One call at a time; a failure is an exception. */
internal interface DraftRows {
    /** Replaces the text and its waiting PUT in one step, or changes nothing. */
    suspend fun write(owner: SessionRoutes.Session, draft: Draft)

    suspend fun readAll(owner: SessionRoutes.Session): List<Draft>

    suspend fun discard(id: UUID)

    /** False: some of it may be left, so nothing more is written. An exception: the next person must not come in. */
    suspend fun clear(): Boolean
}

/** UI-thread state for a single activation. A retry reuses the original operation ID. */
internal class DraftStore(
    private val files: DraftRows?,
    private val current: () -> SessionRoutes.Session?,
) {
    private val writer = Mutex()
    private val disk = OffMain.lanes(1)
    private var owner: SessionRoutes.Session? = null
    private val local = linkedMapOf<UUID, Draft>()
    private var durable = files != null

    private fun owns(tag: SessionRoutes.Session) = current() === tag && owner === tag

    private fun bind(tag: SessionRoutes.Session): Boolean {
        if (current() !== tag) return false
        if (owner == null) owner = tag
        return owner === tag
    }

    fun get(tag: SessionRoutes.Session, id: UUID) = if (owns(tag)) local[id] else null

    fun pending(tag: SessionRoutes.Session): List<Draft> =
        if (owns(tag)) local.values.filter { it.operation != null } else emptyList()

    fun next(tag: SessionRoutes.Session): Draft? =
        if (owns(tag)) local.values.firstOrNull { it.operation != null } else null

    /** Give other drafts a turn without rewriting the file or changing a retry's identity. */
    fun retryLast(tag: SessionRoutes.Session, attempted: Draft) {
        if (local.size < 2 || get(tag, attempted.id) !== attempted) return
        local.remove(attempted.id)
        local[attempted.id] = attempted
    }

    suspend fun save(
        tag: SessionRoutes.Session,
        id: UUID,
        body: String,
        ifMatch: String,
        enqueue: Boolean = false,
    ): Saved = writer.withLock {
        if (!bind(tag)) return@withLock Saved.STALE
        val operation = if (enqueue) UUID.randomUUID() else null
        put(tag, Draft(id, body, ifMatch, operation))
    }

    /** A denial keeps the previous version. A successful PUT supplies its new version. */
    suspend fun settle(tag: SessionRoutes.Session, sent: Draft, nextMatch: String): Saved =
        writer.withLock {
            if (sent.operation == null || get(tag, sent.id) !== sent) return@withLock Saved.STALE
            put(tag, Draft(sent.id, sent.body, nextMatch, null))
        }

    private suspend fun put(tag: SessionRoutes.Session, draft: Draft): Saved {
        local[draft.id] = draft
        if (!tag.personal || files == null) return Saved.MEMORY
        val saved = withContext(NonCancellable) {
            if (durable && tag.canRecoverDrafts && disk { files.write(tag, draft) } != null) {
                true
            } else {
                // The previous queued PUT is obsolete even when we could not replace it.
                tag.canRecoverDrafts = false
                disk { files.discard(draft.id) }
                false
            }
        }
        if (!owns(tag)) return Saved.STALE
        return if (saved) Saved.DISK else Saved.MEMORY
    }

    /** Only an empty owner may reload the same verified activation. Never queue a partial set. */
    suspend fun restore(tag: SessionRoutes.Session): Boolean = writer.withLock {
        if (!tag.personal || !tag.canRecoverDrafts || !durable || files == null || local.isNotEmpty() || !bind(tag)) {
            return@withLock false
        }
        val restored = disk { files.readAll(tag) } ?: run {
            tag.canRecoverDrafts = false
            return@withLock false
        }
        if (!owns(tag)) return@withLock false
        restored.associateByTo(local) { it.id }
        true
    }

    suspend fun clear(): Boolean {
        owner = null
        local.clear()
        val storage = files ?: return true
        return withContext(NonCancellable) {
            writer.withLock {
                val clean = disk { storage.clear() }
                durable = clean == true
                clean != null
            }
        }
    }

    private suspend fun <T> disk(operation: suspend () -> T): T? {
        return try {
            withContext(disk) { operation() }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            // Storage failures disable durable drafts only. Never print private data.
            durable = false
            null
        }
    }
}
