package dev.tribe.app.studio

import dev.tribe.app.Fault
import dev.tribe.app.PageState
import dev.tribe.app.net.Heard
import dev.tribe.app.net.Network
import dev.tribe.app.net.Refusal
import dev.tribe.app.net.fault
import dev.tribe.contracts.Answer
import dev.tribe.contracts.Api
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** The calls of the creator's pages. Each brings its value, or the [Fault] that a page can say. */
internal class StudioCalls(private val api: Api, private val network: () -> Network) {
    suspend fun <T> ask(call: suspend Api.() -> Answer<T>): Heard<T> = when (val answer = api.call()) {
        is Answer.Value -> Heard.Value(answer.value, null)
        is Answer.Problem -> Heard.No(answer.fault())
        is Answer.NoNetwork -> Heard.No(network().fault())
    }

    /** For a step that the next one needs: without a value it is a [Refusal]. */
    suspend fun <T> must(call: suspend Api.() -> Answer<T>): T = when (val heard = ask(call)) {
        is Heard.Value -> heard.value
        is Heard.No -> throw Refusal(heard.fault)
    }
}

/** A page on which the creator works: it is asked for once, and from then on it holds what he did. */
internal class Desk<T>(private val scope: CoroutineScope, private val ask: suspend () -> Heard<T>) {
    private val shown = MutableStateFlow<PageState<T>>(PageState.Loading)
    val state: StateFlow<PageState<T>> = shown.asStateFlow()

    /** Null while there is nothing to work on. */
    val now: T? get() = (shown.value as? PageState.Ready<T>)?.data

    init {
        load()
    }

    fun load() {
        shown.value = PageState.Loading
        scope.launch {
            shown.value = when (val heard = ask()) {
                is Heard.Value -> PageState.Ready(heard.value, heard.asOf)
                is Heard.No -> (heard.fault as? Fault.Gone)?.let { PageState.Gone(it.reason) }
                    ?: PageState.Failed(heard.fault, ::load)
            }
        }
    }

    fun change(how: (T) -> T) = shown.update { if (it is PageState.Ready) it.copy(data = how(it.data)) else it }
}
