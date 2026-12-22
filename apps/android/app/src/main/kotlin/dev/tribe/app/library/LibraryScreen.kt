package dev.tribe.app.library

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** What this viewer keeps; the fourth tab. */
@Composable
internal fun LibraryScreen() = LibraryPage(PageState.Empty)

@Composable
internal fun LibraryPage(state: PageState<Unit>) = Page(R.string.library_you_title, state) {}
