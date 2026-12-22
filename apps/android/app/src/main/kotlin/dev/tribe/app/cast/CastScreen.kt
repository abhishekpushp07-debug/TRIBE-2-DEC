package dev.tribe.app.cast

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The TVs near this phone. */
@Composable
internal fun CastScreen() = CastPage(PageState.Empty)

@Composable
internal fun CastPage(state: PageState<Unit>) = Page(R.string.cast_cast_title, state) {}
