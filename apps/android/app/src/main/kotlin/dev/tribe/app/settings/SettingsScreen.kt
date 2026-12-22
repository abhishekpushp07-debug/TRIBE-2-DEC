package dev.tribe.app.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Galaxy
import dev.tribe.app.ui.Heading
import dev.tribe.app.ui.Page
import dev.tribe.app.ui.SettingsRow

/** Every setting. The [rows] come from the folders that they belong to. */
@Composable
internal fun SettingsScreen(rows: List<SettingsRow>) =
    SettingsPage(if (rows.isEmpty()) PageState.Empty else PageState.Ready(rows))

@Composable
internal fun SettingsPage(state: PageState<List<SettingsRow>>) = Page(R.string.settings_settings_title, state) { rows ->
    Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(Galaxy.gap)) {
        for ((part, inside) in rows.sortedBy { it.part }.groupBy { it.part }) {
            Heading(stringResource(part.title))
            inside.forEach { it.draw() }
        }
    }
}
