package dev.tribe.app.safety

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The one age step before a UA16 drama. */
@Composable
internal fun AgeStepScreen(drama: String) = AgeStepPage(PageState.Empty)

@Composable
internal fun AgeStepPage(state: PageState<Unit>) = Page(R.string.safety_age_title, state) {}
