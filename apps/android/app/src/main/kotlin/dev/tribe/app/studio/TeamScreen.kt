package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Who works on this channel. */
@Composable
internal fun TeamScreen() = TeamPage(PageState.Empty)

@Composable
internal fun TeamPage(state: PageState<Unit>) = Page(R.string.studio_team_title, state) {}
