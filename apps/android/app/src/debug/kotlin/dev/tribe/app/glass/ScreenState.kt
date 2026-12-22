package dev.tribe.app.glass

import androidx.annotation.StringRes
import dev.tribe.app.R

/** The five states that the guide shows. The app has its own in `PageState.kt`. */
internal sealed interface ScreenState<out T> {
    data object Loading : ScreenState<Nothing>

    data object Empty : ScreenState<Nothing>

    data class Ready<T>(val data: T) : ScreenState<T>

    data object AccessChanged : ScreenState<Nothing>

    class Failed(val retry: (() -> Unit)?) : ScreenState<Nothing> {
        @get:StringRes val text: Int get() = R.string.failed
    }
}
