package dev.tribe.app.offline

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** How much, how good, and is there room. */
@Composable
internal fun DownloadScreen(drama: String) = DownloadPage(PageState.Empty)

@Composable
internal fun DownloadPage(state: PageState<Unit>) = Page(R.string.offline_download_title, state) {}
