package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Codes that open episodes. */
@Composable
internal fun CodesScreen(drama: String) = CodesPage(PageState.Empty)

@Composable
internal fun CodesPage(state: PageState<Unit>) = Page(R.string.studio_codes_title, state) {}
