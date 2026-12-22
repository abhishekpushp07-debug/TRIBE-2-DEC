package dev.tribe.app.safety

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Tell us what is wrong with something. */
@Composable
internal fun ReportScreen(kind: String, id: String) = ReportPage(PageState.Empty)

@Composable
internal fun ReportPage(state: PageState<Unit>) = Page(R.string.safety_report_title, state) {}
