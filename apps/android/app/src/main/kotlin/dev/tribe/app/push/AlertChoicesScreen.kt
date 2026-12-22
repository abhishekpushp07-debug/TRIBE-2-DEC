package dev.tribe.app.push

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Which alerts may come. */
@Composable
internal fun AlertChoicesScreen() = AlertChoicesPage(PageState.Empty)

@Composable
internal fun AlertChoicesPage(state: PageState<Unit>) = Page(R.string.push_alerts_title, state) {}
