package dev.tribe.app.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import dev.tribe.app.GoneReason

/** The one calm card for everything that is not there any more: why, and what to do now. */
@Composable
internal fun Gone(reason: GoneReason, modifier: Modifier = Modifier) = Notice(reason.text(), modifier)
