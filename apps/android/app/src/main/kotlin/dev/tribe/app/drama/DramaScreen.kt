package dev.tribe.app.drama

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** One drama and its episodes. */
@Composable
internal fun DramaScreen(id: String) = DramaPage(PageState.Empty)

@Composable
internal fun DramaPage(state: PageState<Unit>) = Page(R.string.drama_drama_title, state) {}
