package dev.tribe.app.ui

import androidx.activity.compose.ReportDrawnWhen
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import dev.tribe.app.Action
import dev.tribe.app.PageState
import dev.tribe.app.R

/**
 * A page with its name and one of the five states. [ready] draws what is there and brings its own scrolling; the other four
 * look the same on every page. [empty] is the sentence of an empty page.
 */
@Composable
internal fun <T> Page(
    @StringRes title: Int,
    state: PageState<T>,
    @StringRes empty: Int = R.string.ui_empty,
    ready: @Composable ColumnScope.(T) -> Unit,
) {
    // The time of a start ends with the first page that is more than "loading".
    ReportDrawnWhen { state !is PageState.Loading }
    Column(Modifier.fillMaxSize().padding(horizontal = Galaxy.space), Arrangement.spacedBy(Galaxy.space)) {
        Heading(stringResource(title), Modifier.padding(top = Galaxy.space), Galaxy.title)
        if (state is PageState.Ready) {
            state.fault?.let { Notice(it.text()) }
            ready(state.data)
        } else {
            Column(Modifier.verticalScroll(rememberScrollState())) { Without(state, empty) }
        }
    }
}

/** The four states that have nothing of the page to show. */
@Composable
private fun Without(state: PageState<*>, @StringRes empty: Int) = when (state) {
    is PageState.Ready -> Unit
    PageState.Loading -> Notice(R.string.ui_loading)
    PageState.Empty -> Notice(empty)
    is PageState.Failed -> Notice(state.fault.text(), action = Action(R.string.ui_retry, state.retry))
    is PageState.Gone -> Gone(state.reason)
}

/** A sentence on glass with one thing to do at most. A change of it is spoken. */
@Composable
internal fun Notice(@StringRes text: Int, modifier: Modifier = Modifier, action: Action? = null) {
    Column(
        modifier
            .widthIn(max = Galaxy.readable)
            .fillMaxWidth()
            .background(Galaxy.scrim, Galaxy.card)
            .border(Galaxy.hairline, Galaxy.rim, Galaxy.card)
            .padding(Galaxy.space),
        Arrangement.spacedBy(Galaxy.space),
        Alignment.Start,
    ) {
        Text(text, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        action?.let { Button(it.label, strong = true, act = it.act) }
    }
}
