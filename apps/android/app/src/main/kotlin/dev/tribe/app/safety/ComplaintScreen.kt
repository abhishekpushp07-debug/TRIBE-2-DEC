package dev.tribe.app.safety

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Who answers a complaint, and by when. */
@Composable
internal fun ComplaintScreen() = ComplaintPage(PageState.Empty)

@Composable
internal fun ComplaintPage(state: PageState<Unit>) = Page(R.string.safety_complaint_title, state) {}
