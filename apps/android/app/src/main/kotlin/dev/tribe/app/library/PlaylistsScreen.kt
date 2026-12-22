package dev.tribe.app.library

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The viewer's playlists. */
@Composable
internal fun PlaylistsScreen() = PlaylistsPage(PageState.Empty)

@Composable
internal fun PlaylistsPage(state: PageState<Unit>) = Page(R.string.library_playlists_title, state) {}
