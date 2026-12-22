package dev.tribe.app.feed

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** New episodes of what the viewer follows; the third tab. */
@Composable
internal fun FollowingScreen() = FollowingPage(PageState.Empty)

@Composable
internal fun FollowingPage(state: PageState<Unit>) = Page(R.string.feed_following_title, state) {}
