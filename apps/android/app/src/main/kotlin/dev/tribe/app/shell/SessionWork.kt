package dev.tribe.app.shell

import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.job

/** A UI-owned call registry. Cancellation stops only work started for this account. */
internal class SessionWork(private val current: () -> SessionRoutes.Session?) {
    private val calls = mutableSetOf<Job>()
    val pushToken = Slot(current)
    val signedLink = Slot(current)

    class Slot(private val current: () -> SessionRoutes.Session?) {
        private var value: String? = null

        fun set(tag: SessionRoutes.Session, next: String?): Boolean {
            if (tag !== current()) return false
            value = next
            return true
        }

        fun get(tag: SessionRoutes.Session) = if (tag === current()) value else null

        internal fun clear() {
            value = null
        }
    }

    suspend fun <T> run(tag: SessionRoutes.Session, call: suspend () -> T): T? = coroutineScope {
        if (tag !== current()) return@coroutineScope null
        val job = coroutineContext.job
        calls.add(job)
        try {
            val result = call()
            ensureActive()
            result.takeIf { tag === current() }
        } finally {
            calls.remove(job)
        }
    }

    internal fun revoke() {
        pushToken.clear()
        signedLink.clear()
        val previous = calls.toList()
        calls.clear()
        previous.forEach { it.cancel() }
    }
}
