package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** A creator's first page. */
@Composable
internal fun StudioScreen() = StudioPage(PageState.Empty)

@Composable
internal fun StudioPage(state: PageState<Unit>) = Page(R.string.studio_studio_title, state) {}
