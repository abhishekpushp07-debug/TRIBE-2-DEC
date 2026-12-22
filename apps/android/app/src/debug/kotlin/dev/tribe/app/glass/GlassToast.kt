package dev.tribe.app.glass

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalAccessibilityManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import dev.tribe.app.R
import kotlinx.coroutines.delay

private const val NOTICE_MS = 5_000L

@Composable
internal fun GlassToast(direction: Direction, step: Lesson, undo: () -> Unit, dismiss: () -> Unit) {
    val timeout = LocalAccessibilityManager.current?.calculateRecommendedTimeoutMillis(
        NOTICE_MS,
        containsText = true,
        containsControls = true,
    )?.coerceAtLeast(NOTICE_MS) ?: NOTICE_MS
    LaunchedEffect(step, timeout) {
        delay(timeout)
        dismiss()
    }
    val shape = RoundedCornerShape(24.dp)
    FlowRow(
        Modifier.widthIn(max = 472.dp).fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)
            .clip(shape).background(Glass.Scrim).background(direction.fill).border(1.dp, direction.rim, shape)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Column(
            Modifier.padding(end = 8.dp).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        ) {
            BasicText(
                stringResource(R.string.lesson_credit, step.completed),
                style = Glass.Body.copy(fontWeight = FontWeight.SemiBold),
            )
            val line = if (step.done) stringResource(R.string.lesson_done)
            else stringResource(R.string.lesson_remaining, step.total - step.completed)
            BasicText(line, style = Glass.Label)
        }
        Box(
            Modifier.sizeIn(minWidth = 48.dp, minHeight = 48.dp).clip(CircleShape)
                .background(direction.action).clickable(role = Role.Button, onClick = undo)
                .padding(horizontal = 16.dp, vertical = 8.dp),
            contentAlignment = Alignment.Center,
        ) {
            BasicText(
                stringResource(R.string.lesson_revert),
                style = Glass.Body.copy(color = Glass.Deep, fontWeight = FontWeight.SemiBold),
            )
        }
    }
}
