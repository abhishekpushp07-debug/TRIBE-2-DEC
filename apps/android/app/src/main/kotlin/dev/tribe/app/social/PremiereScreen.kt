package dev.tribe.app.social

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The waiting page of a first showing. */
@Composable
internal fun PremiereScreen(episode: String) = PremierePage(PageState.Empty)

@Composable
internal fun PremierePage(state: PageState<Unit>) = Page(R.string.social_premiere_title, state) {}
