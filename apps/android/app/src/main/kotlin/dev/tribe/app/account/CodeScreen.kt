package dev.tribe.app.account

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The one-time code. */
@Composable
internal fun CodeScreen() = CodePage(PageState.Empty)

@Composable
internal fun CodePage(state: PageState<Unit>) = Page(R.string.account_code_title, state) {}
