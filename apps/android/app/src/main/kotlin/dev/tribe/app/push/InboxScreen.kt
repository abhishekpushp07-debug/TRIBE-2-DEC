package dev.tribe.app.push

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The bell list. */
@Composable
internal fun InboxScreen() = InboxPage(PageState.Empty)

@Composable
internal fun InboxPage(state: PageState<Unit>) = Page(R.string.push_inbox_title, state) {}
