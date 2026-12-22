package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Short lessons for creators. */
@Composable
internal fun GuidesScreen() = GuidesPage(PageState.Empty)

@Composable
internal fun GuidesPage(state: PageState<Unit>) = Page(R.string.studio_guides_title, state) {}
