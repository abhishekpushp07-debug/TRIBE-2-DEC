package dev.tribe.app.safety

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** One of the texts that bind us. */
@Composable
internal fun RulesScreen(text: String) = RulesPage(PageState.Empty)

@Composable
internal fun RulesPage(state: PageState<Unit>) = Page(R.string.safety_rules_title, state) {}
