package dev.tribe.app.comments

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The comments of an episode as a page, for an alert. */
@Composable
internal fun CommentsScreen(episode: String) = CommentsPage(PageState.Empty)

@Composable
internal fun CommentsPage(state: PageState<Unit>) = Page(R.string.comments_comments_title, state) {}
