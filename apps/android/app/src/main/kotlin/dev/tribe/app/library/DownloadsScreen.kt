package dev.tribe.app.library

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** What lies on this phone. */
@Composable
internal fun DownloadsScreen() = DownloadsPage(PageState.Empty)

@Composable
internal fun DownloadsPage(state: PageState<Unit>) = Page(R.string.library_downloads_title, state) {}
