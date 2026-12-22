package dev.tribe.app.safety

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The lock on settings and older dramas. */
@Composable
internal fun PinLockScreen() = PinLockPage(PageState.Empty)

@Composable
internal fun PinLockPage(state: PageState<Unit>) = Page(R.string.safety_lock_title, state) {}
