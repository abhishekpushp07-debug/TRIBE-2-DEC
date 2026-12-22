package dev.tribe.app.library

import androidx.compose.runtime.Composable
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Page

/** Liked episodes. */
@Composable
internal fun LikedScreen() = LikedPage(PageState.Empty)

@Composable
internal fun LikedPage(state: PageState<Unit>) = Page(R.string.library_liked_title, state) {}
