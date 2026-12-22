package dev.tribe.app.safety

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** People this viewer has blocked. */
@Composable
internal fun BlockedScreen() = BlockedPage(PageState.Empty)

@Composable
internal fun BlockedPage(state: PageState<Unit>) = Page(R.string.safety_blocked_title, state) {}
