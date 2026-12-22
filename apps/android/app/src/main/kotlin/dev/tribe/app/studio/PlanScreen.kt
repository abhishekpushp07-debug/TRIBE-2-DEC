package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** When which episode comes out. */
@Composable
internal fun PlanScreen(drama: String) = PlanPage(PageState.Empty)

@Composable
internal fun PlanPage(state: PageState<Unit>) = Page(R.string.studio_plan_title, state) {}
