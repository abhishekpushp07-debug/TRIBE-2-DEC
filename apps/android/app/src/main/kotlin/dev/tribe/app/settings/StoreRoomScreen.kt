package dev.tribe.app.settings

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Room taken on the phone. */
@Composable
internal fun StoreRoomScreen() = StoreRoomPage(PageState.Empty)

@Composable
internal fun StoreRoomPage(state: PageState<Unit>) = Page(R.string.settings_storage_title, state) {}
