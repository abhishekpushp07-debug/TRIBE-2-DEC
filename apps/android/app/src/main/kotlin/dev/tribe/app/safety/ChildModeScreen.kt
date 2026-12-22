package dev.tribe.app.safety

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** What a child may watch here. */
@Composable
internal fun ChildModeScreen() = ChildModePage(PageState.Empty)

@Composable
internal fun ChildModePage(state: PageState<Unit>) = Page(R.string.safety_child_title, state) {}
