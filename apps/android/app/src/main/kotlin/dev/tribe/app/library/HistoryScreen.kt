package dev.tribe.app.library

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Watched episodes by day. */
@Composable
internal fun HistoryScreen() = HistoryPage(PageState.Empty)

@Composable
internal fun HistoryPage(state: PageState<Unit>) = Page(R.string.library_history_title, state) {}
