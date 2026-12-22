package dev.tribe.app.upload

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** A new episode from this phone. */
@Composable
internal fun UploadScreen() = UploadPage(PageState.Empty)

@Composable
internal fun UploadPage(state: PageState<Unit>) = Page(R.string.upload_upload_title, state) {}
