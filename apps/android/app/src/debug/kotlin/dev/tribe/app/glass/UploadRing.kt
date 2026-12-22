package dev.tribe.app.glass

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import dev.tribe.app.R
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

private const val MB = 1_000_000L

@Composable
internal fun UploadSample(direction: Direction) {
    val initial = remember { UploadProgress(8 * MB, 2 * MB) }
    var progress by remember { mutableStateOf(initial) }
    Panel(stringResource(R.string.upload_title), direction) {
        val amount = stringResource(R.string.upload_amount, progress.confirmed / MB, progress.total / MB)
        UploadRing(progress, amount)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            when (progress.stage) {
                UploadStage.ACTIVE -> {
                    val next = progress.confirmed + 2 * MB
                    GuideAction(stringResource(R.string.upload_pause), direction) { progress = progress.pause() }
                    GuideAction(stringResource(R.string.upload_next), direction) { progress = progress.confirm(next) }
                }
                UploadStage.PAUSED ->
                    GuideAction(stringResource(R.string.upload_resume), direction) { progress = progress.resume() }
                UploadStage.COMPLETE ->
                    GuideAction(stringResource(R.string.upload_restart), direction) { progress = initial }
            }
        }
    }
}

@Composable
internal fun UploadRing(progress: UploadProgress, amount: String) {
    val status = stringResource(
        when (progress.stage) {
            UploadStage.ACTIVE -> R.string.upload_active
            UploadStage.PAUSED -> R.string.upload_paused
            UploadStage.COMPLETE -> R.string.upload_complete
        },
    )
    val percent = stringResource(R.string.upload_percent, progress.percent)
    FlowRow(
        Modifier.fillMaxWidth().clearAndSetSemantics {
            contentDescription = status
            stateDescription = "$percent · $amount"
            progressBarRangeInfo = ProgressBarRangeInfo(progress.percent.toFloat(), 0f..100f)
            liveRegion = LiveRegionMode.Polite
        },
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.size(108.dp).drawBehind { starRing(progress.percent) },
            contentAlignment = Alignment.Center,
        ) {
            BasicText(percent, style = Glass.Body.copy(fontWeight = FontWeight.SemiBold))
        }
        Column {
            BasicText(status, style = Glass.Body)
            BasicText(amount, style = Glass.Label)
        }
    }
}

private fun DrawScope.starRing(percent: Int) {
    val radius = size.minDimension / 2f - 6.dp.toPx()
    fun point(at: Int): Offset {
        val angle = at * PI / 50
        return center + Offset(sin(angle).toFloat(), -cos(angle).toFloat()) * radius
    }
    for (mark in 0 until 100 step 5) {
        if (mark < percent) drawCircle(Glass.Star, 3.dp.toPx(), point(mark))
        else drawCircle(Glass.Muted, 1.5.dp.toPx(), point(mark))
    }
    drawCircle(Glass.Warm, 5.dp.toPx(), point(percent))
}
