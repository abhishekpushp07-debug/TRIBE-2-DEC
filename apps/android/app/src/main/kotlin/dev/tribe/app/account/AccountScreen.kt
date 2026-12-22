package dev.tribe.app.account

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The signed-in account. */
@Composable
internal fun AccountScreen() = AccountPage(PageState.Empty)

@Composable
internal fun AccountPage(state: PageState<Unit>) = Page(R.string.account_account_title, state) {}
