package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Name, handle and picture. */
@Composable
internal fun ChannelFormScreen() = ChannelFormPage(PageState.Empty)

@Composable
internal fun ChannelFormPage(state: PageState<Unit>) = Page(R.string.studio_mychannel_title, state) {}
