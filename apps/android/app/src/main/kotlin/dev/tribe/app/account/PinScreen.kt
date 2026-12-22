package dev.tribe.app.account

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Entering or making the PIN. */
@Composable
internal fun PinScreen() = PinPage(PageState.Empty)

@Composable
internal fun PinPage(state: PageState<Unit>) = Page(R.string.account_pin_title, state) {}
