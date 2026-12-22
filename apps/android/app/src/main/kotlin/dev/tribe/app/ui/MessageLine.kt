package dev.tribe.app.ui

import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalAccessibilityManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import dev.tribe.app.Action
import kotlinx.coroutines.delay

private const val SHOWN_MS = 5_000L

/** One line over everything, spoken once. It goes by itself, later for somebody who needs more time. */
@Composable
internal fun MessageLine(@StringRes text: Int, action: Action?, modifier: Modifier = Modifier, gone: () -> Unit) {
    val patience = LocalAccessibilityManager.current
        ?.calculateRecommendedTimeoutMillis(SHOWN_MS, containsText = true, containsControls = action != null)
    LaunchedEffect(gone) {
        delay(patience ?: SHOWN_MS)
        gone()
    }
    FlowRow(
        modifier
            .safeDrawingPadding()
            .padding(Galaxy.space)
            .widthIn(max = Galaxy.readable)
            .background(Galaxy.deep, Galaxy.card)
            .border(Galaxy.hairline, Galaxy.rim, Galaxy.card)
            .padding(horizontal = Galaxy.space, vertical = Galaxy.gap)
            .semantics { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(Galaxy.space),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text, Modifier.padding(vertical = Galaxy.gap))
        action?.let { one ->
            Button(one.label) {
                one.act()
                gone()
            }
        }
    }
}
