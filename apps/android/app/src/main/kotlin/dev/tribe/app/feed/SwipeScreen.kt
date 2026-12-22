package dev.tribe.app.feed

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The swipe feed; the second tab. */
@Composable
internal fun SwipeScreen() = SwipePage(PageState.Empty)

@Composable
internal fun SwipePage(state: PageState<Unit>) = Page(R.string.feed_swipe_title, state) {}
