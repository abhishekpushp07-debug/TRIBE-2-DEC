package dev.tribe.app.home

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The whole of one shelf. */
@Composable
internal fun ShelfScreen(list: String, genre: String?) = ShelfPage(PageState.Empty)

@Composable
internal fun ShelfPage(state: PageState<Unit>) = Page(R.string.home_shelf_title, state) {}
