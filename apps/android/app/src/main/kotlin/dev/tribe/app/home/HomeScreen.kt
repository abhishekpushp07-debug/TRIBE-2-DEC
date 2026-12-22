package dev.tribe.app.home

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Shelves of dramas; the first tab. */
@Composable
internal fun HomeScreen() = HomePage(PageState.Empty)

@Composable
internal fun HomePage(state: PageState<Unit>) = Page(R.string.home_home_title, state) {}
