package dev.tribe.app.library

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** One playlist. */
@Composable
internal fun PlaylistScreen(id: String) = PlaylistPage(PageState.Empty)

@Composable
internal fun PlaylistPage(state: PageState<Unit>) = Page(R.string.library_playlist_title, state) {}
