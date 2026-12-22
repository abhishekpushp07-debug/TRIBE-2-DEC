package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Mending caption lines. */
@Composable
internal fun CaptionEditorScreen(episode: String) = CaptionEditorPage(PageState.Empty)

@Composable
internal fun CaptionEditorPage(state: PageState<Unit>) = Page(R.string.studio_captions_title, state) {}
