package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Choosing and cutting a cover. */
@Composable
internal fun CoverScreen(drama: String) = CoverPage(PageState.Empty)

@Composable
internal fun CoverPage(state: PageState<Unit>) = Page(R.string.studio_cover_title, state) {}
