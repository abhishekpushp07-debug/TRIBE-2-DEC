package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The leaving curve of one episode. */
@Composable
internal fun CurveScreen(episode: String) = CurvePage(PageState.Empty)

@Composable
internal fun CurvePage(state: PageState<Unit>) = Page(R.string.studio_curve_title, state) {}
