package dev.tribe.app.account

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The first step of signing in: the number. */
@Composable
internal fun NumberScreen() = NumberPage(PageState.Empty)

@Composable
internal fun NumberPage(state: PageState<Unit>) = Page(R.string.account_signin_title, state) {}
