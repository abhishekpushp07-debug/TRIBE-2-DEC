package dev.tribe.app.shell

import androidx.annotation.StringRes
import dev.tribe.app.R

/** A new state replaces the old view. Denials and errors cannot carry stale content. */
internal sealed interface ScreenState<out T> {
    data object Loading : ScreenState<Nothing>
    data object Empty : ScreenState<Nothing>
    data class Ready<T>(val data: T) : ScreenState<T>
    data object AccessChanged : ScreenState<Nothing>

    class Failed private constructor(
        @StringRes val text: Int,
        val retry: (() -> Unit)?,
    ) : ScreenState<Nothing> {
        constructor(retry: () -> Unit) : this(R.string.failed, retry)

        companion object {
            fun network() = Failed(R.string.problem_network, null)
            fun invalidResponse() = Failed(R.string.problem_generic, null)

            /** Only accept the generated client's status and code. Never echo a server message. */
            fun problem(status: Int, code: String): Failed {
                val text = when (status to code) {
                    400 to "VALIDATION_FAILED" -> R.string.problem_invalid
                    401 to "NOT_AUTHENTICATED", 401 to "SESSION_EXPIRED" -> R.string.problem_sign_in
                    403 to "FORBIDDEN" -> R.string.problem_forbidden
                    404 to "NOT_FOUND" -> R.string.problem_missing
                    413 to "BODY_TOO_LARGE", 413 to "PAYLOAD_TOO_LARGE" -> R.string.problem_size
                    429 to "RATE_LIMITED" -> R.string.problem_limit
                    503 to "DB_UNAVAILABLE", 503 to "SHUTTING_DOWN" -> R.string.problem_unavailable
                    else -> R.string.problem_generic
                }
                return Failed(text, null)
            }
        }
    }
}
