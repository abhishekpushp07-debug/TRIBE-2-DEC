package dev.tribe.app.account

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The phones of this account. */
@Composable
internal fun PhonesScreen() = PhonesPage(PageState.Empty)

@Composable
internal fun PhonesPage(state: PageState<Unit>) = Page(R.string.account_phones_title, state) {}
