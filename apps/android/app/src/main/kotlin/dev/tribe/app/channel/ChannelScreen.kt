package dev.tribe.app.channel

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** A creator's page. */
@Composable
internal fun ChannelScreen(handle: String) = ChannelPage(PageState.Empty)

@Composable
internal fun ChannelPage(state: PageState<Unit>) = Page(R.string.channel_channel_title, state) {}
