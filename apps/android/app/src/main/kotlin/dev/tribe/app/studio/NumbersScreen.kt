package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Views and watch time. */
@Composable
internal fun NumbersScreen(drama: String?) = NumbersPage(PageState.Empty)

@Composable
internal fun NumbersPage(state: PageState<Unit>) = Page(R.string.studio_numbers_title, state) {}
