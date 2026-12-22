package dev.tribe.app.settings

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Quality, small window, sound with the screen off. */
@Composable
internal fun PlaySettingsScreen() = PlaySettingsPage(PageState.Empty)

@Composable
internal fun PlaySettingsPage(state: PageState<Unit>) = Page(R.string.settings_playing_title, state) {}
