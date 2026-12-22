package dev.tribe.app.ui

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import dev.tribe.app.R

/** The parts of the settings page, in their order. */
internal enum class SettingsPart(@StringRes val title: Int) {
    WATCHING(R.string.ui_settings_watching),
    ALERTS(R.string.ui_settings_alerts),
    SAFETY(R.string.ui_settings_safety),
    ACCOUNT(R.string.ui_settings_account),
    PHONE(R.string.ui_settings_phone),
    HELP(R.string.ui_settings_help),
}

/** One row of the settings page. The folder that it belongs to brings it in its `…Settings.kt`. */
internal class SettingsRow(val part: SettingsPart, val draw: @Composable () -> Unit)
