package dev.tribe.app.account

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** What is lost by signing out, and one yes. */
@Composable
internal fun SignOutScreen() = SignOutPage(PageState.Empty)

@Composable
internal fun SignOutPage(state: PageState<Unit>) = Page(R.string.account_signout_title, state) {}
