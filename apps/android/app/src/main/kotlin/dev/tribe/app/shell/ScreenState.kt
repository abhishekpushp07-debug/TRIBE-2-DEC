package dev.tribe.app.shell

/** A new state replaces the old view. Denials and errors cannot carry stale content. */
internal sealed interface ScreenState<out T> {
    data object Loading : ScreenState<Nothing>
    data object Empty : ScreenState<Nothing>
    data class Ready<T>(val data: T) : ScreenState<T>
    class Failed(val retry: () -> Unit) : ScreenState<Nothing>
    data object AccessChanged : ScreenState<Nothing>
}
