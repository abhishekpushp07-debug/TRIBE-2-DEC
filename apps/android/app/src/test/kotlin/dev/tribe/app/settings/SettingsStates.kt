package dev.tribe.app.settings

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf
import dev.tribe.app.ui.SettingsPart
import dev.tribe.app.ui.SettingsRow
import dev.tribe.app.ui.Text

/** Every screen of this folder in every state it can have. */
internal val settingsStates: List<Shown> = listOf(
    statesOf(Screen.Settings, SettingsPart.entries.map { SettingsRow(it) { Text(it.title) } }) { SettingsPage(it) },
    statesOf(Screen.Language) { LanguagePage(it) },
    statesOf(Screen.PlaySettings) { PlaySettingsPage(it) },
    statesOf(Screen.StoreRoom) { StoreRoomPage(it) },
).flatten()
