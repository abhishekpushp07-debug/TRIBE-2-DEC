package dev.tribe.app.net

import dev.tribe.app.Fault
import dev.tribe.app.PageState
import kotlin.random.Random
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * One page as a [state], for the state holder of a screen: `PageLoad(scope, { pages.ask { Api(it).getHome("hi") } })`. It
 * starts to load when it is made. A busy server is asked again by itself, after the seconds that it named and a random part
 * of 15 more, so that a crowd does not come back at once.
 */
internal class PageLoad<T>(
    private val scope: CoroutineScope,
    private val asked: () -> Flow<Heard<T>>,
    private val isEmpty: (T) -> Boolean = { false },
) {
    private val shown = MutableStateFlow<PageState<T>>(PageState.Loading)
    private var job: Job? = null
    val state: StateFlow<PageState<T>> = shown.asStateFlow()

    init {
        load()
    }

    /** Asks again; what is on the page stays until something better comes. */
    fun load() {
        job?.cancel()
        if (shown.value !is PageState.Ready) shown.value = PageState.Loading
        job = scope.launch {
            var busy: Fault.Busy? = null
            do {
                busy?.let { delay((it.seconds ?: 0) * 1000 + Random.nextLong(SPREAD_MS)) }
                busy = null
                asked().collect { heard ->
                    busy = (heard as? Heard.No)?.fault as? Fault.Busy
                    shown.value = after(heard)
                }
            } while (busy != null)
        }
    }

    private fun after(heard: Heard<T>): PageState<T> {
        if (heard is Heard.Value) {
            return if (isEmpty(heard.value)) PageState.Empty else PageState.Ready(heard.value, heard.asOf)
        }
        val fault = (heard as Heard.No).fault
        val before = shown.value
        return when {
            fault is Fault.Gone -> PageState.Gone(fault.reason)
            before is PageState.Ready -> before.copy(fault = fault)
            else -> PageState.Failed(fault, ::load)
        }
    }

    private companion object {
        const val SPREAD_MS = 15_000L
    }
}
