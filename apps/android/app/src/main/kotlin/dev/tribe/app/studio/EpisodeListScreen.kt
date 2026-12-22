package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** All episodes of one drama. */
@Composable
internal fun EpisodeListScreen(drama: String) = EpisodeListPage(PageState.Empty)

@Composable
internal fun EpisodeListPage(state: PageState<Unit>) = Page(R.string.studio_myepisodes_title, state) {}
