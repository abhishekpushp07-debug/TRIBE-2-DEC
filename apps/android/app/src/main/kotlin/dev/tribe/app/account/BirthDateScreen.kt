package dev.tribe.app.account

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Asked once, checked and not kept. */
@Composable
internal fun BirthDateScreen() = BirthDatePage(PageState.Empty)

@Composable
internal fun BirthDatePage(state: PageState<Unit>) = Page(R.string.account_birthdate_title, state) {}
