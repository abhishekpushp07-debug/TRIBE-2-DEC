package dev.tribe.app.feed

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The choices of the first start. */
@Composable
internal fun FirstChoicesScreen() = FirstChoicesPage(PageState.Empty)

@Composable
internal fun FirstChoicesPage(state: PageState<Unit>) = Page(R.string.feed_choices_title, state) {}
