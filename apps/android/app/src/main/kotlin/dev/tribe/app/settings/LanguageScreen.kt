package dev.tribe.app.settings

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** The language of the app. */
@Composable
internal fun LanguageScreen() = LanguagePage(PageState.Empty)

@Composable
internal fun LanguagePage(state: PageState<Unit>) = Page(R.string.settings_language_title, state) {}
