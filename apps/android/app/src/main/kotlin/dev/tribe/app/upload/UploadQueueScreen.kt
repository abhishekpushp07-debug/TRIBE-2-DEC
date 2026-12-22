package dev.tribe.app.upload

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** What is on its way to us. */
@Composable
internal fun UploadQueueScreen() = UploadQueuePage(PageState.Empty)

@Composable
internal fun UploadQueuePage(state: PageState<Unit>) = Page(R.string.upload_uploads_title, state) {}
