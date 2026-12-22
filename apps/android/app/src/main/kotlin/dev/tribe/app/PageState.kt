package dev.tribe.app

import java.time.Instant

/** The five states of a page. `ui/Page.kt` draws four of them, the page itself only [Ready]. */
internal sealed interface PageState<out T> {
    data object Loading : PageState<Nothing>

    /**
     * [asOf] is the server's time of the copy on this phone; null: the server has just said it. [fault] tells why there is
     * nothing newer than the copy.
     */
    data class Ready<T>(val data: T, val asOf: Instant? = null, val fault: Fault? = null) : PageState<T>

    data object Empty : PageState<Nothing>

    class Failed(val fault: Fault, val retry: () -> Unit) : PageState<Nothing>

    data class Gone(val reason: GoneReason) : PageState<Nothing>
}
