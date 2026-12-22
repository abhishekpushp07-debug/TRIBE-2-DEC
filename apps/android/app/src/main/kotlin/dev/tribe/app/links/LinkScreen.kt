package dev.tribe.app.links

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** A shared link on its way to its drama. */
@Composable
internal fun LinkScreen(code: String) = LinkPage(PageState.Empty)

@Composable
internal fun LinkPage(state: PageState<Unit>) = Page(R.string.links_link_title, state) {}
