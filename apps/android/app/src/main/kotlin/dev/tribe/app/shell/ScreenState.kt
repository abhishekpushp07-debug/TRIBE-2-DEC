package dev.tribe.app.shell

import androidx.annotation.StringRes
import dev.tribe.app.R
import dev.tribe.app.ui.text
import dev.tribe.contracts.Answer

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

            /** Shows the app's own sentence for the code. Never echo a server message. */
            fun problem(problem: Answer.Problem) = Failed(problem.code.text(), null)
        }
    }
}
