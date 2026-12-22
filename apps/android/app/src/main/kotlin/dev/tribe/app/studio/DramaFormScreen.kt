package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The texts of one drama. */
@Composable
internal fun DramaFormScreen(id: String) = DramaFormPage(PageState.Empty)

@Composable
internal fun DramaFormPage(state: PageState<Unit>) = Page(R.string.studio_mydrama_title, state) {}
