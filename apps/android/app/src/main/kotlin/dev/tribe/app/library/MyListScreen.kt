package dev.tribe.app.library

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Dramas kept for later. */
@Composable
internal fun MyListScreen() = MyListPage(PageState.Empty)

@Composable
internal fun MyListPage(state: PageState<Unit>) = Page(R.string.library_mylist_title, state) {}
