package dev.tribe.app.search

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The search box and what it finds. */
@Composable
internal fun SearchScreen(words: String?) = SearchPage(PageState.Empty)

@Composable
internal fun SearchPage(state: PageState<Unit>) = Page(R.string.search_search_title, state) {}
