package dev.tribe.app.social

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Followed channels and dramas. */
@Composable
internal fun FollowsScreen() = FollowsPage(PageState.Empty)

@Composable
internal fun FollowsPage(state: PageState<Unit>) = Page(R.string.social_follows_title, state) {}
