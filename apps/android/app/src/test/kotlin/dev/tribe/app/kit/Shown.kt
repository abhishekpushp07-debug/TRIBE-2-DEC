package dev.tribe.app.kit

import androidx.compose.runtime.Composable
import dev.tribe.app.Fault
import dev.tribe.app.GoneReason
import dev.tribe.app.PageState
import dev.tribe.app.Screen

/** One screen in one [state], as the every-screen check draws it. */
internal class Shown(val screen: Screen, val state: String, val draw: @Composable () -> Unit)

/** The five states of a page; [ready] is what it shows when all is well. A state of its own is one more [Shown]. */
internal fun <T> statesOf(screen: Screen, ready: T, page: @Composable (PageState<T>) -> Unit): List<Shown> = listOf(
    "loading" to PageState.Loading,
    "ready" to PageState.Ready(ready),
    "empty" to PageState.Empty,
    "failed" to PageState.Failed(Fault.Offline) {},
    "gone" to PageState.Gone(GoneReason.CREATOR),
).map { (name, state) -> Shown(screen, name) { page(state) } }

/** The states of a page that has nothing to show yet. */
internal fun statesOf(screen: Screen, page: @Composable (PageState<Unit>) -> Unit): List<Shown> =
    statesOf(screen, Unit, page)
