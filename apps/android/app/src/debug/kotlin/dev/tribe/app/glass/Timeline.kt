package dev.tribe.app.glass

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import dev.tribe.app.R

@Composable
internal fun Timeline(direction: Direction, state: PlayerState, update: (PlayerState) -> Unit) {
    val end = PlayerState.DURATION
    val label = stringResource(R.string.player_scrub)
    val spoken = stringResource(R.string.player_position, state.seconds, end)
    val inset = with(LocalDensity.current) { 12.dp.toPx() }
    var focused by remember { mutableStateOf(false) }
    // Changing the timestamp must not restart the active drag.
    val scrub by rememberUpdatedState { x: Float, width: Float ->
        update(state.scrub(x, width, inset))
    }
    Canvas(
        Modifier.fillMaxWidth().height(48.dp)
            .semantics {
                contentDescription = label
                stateDescription = spoken
                progressBarRangeInfo = ProgressBarRangeInfo(state.seconds.toFloat(), 0f..end.toFloat(), end - 1)
                setProgress { target ->
                    val next = state.seek(target)
                    if (next != state) update(next)
                    next != state
                }
            }
            .onKeyEvent { event ->
                if (event.type != KeyEventType.KeyDown) return@onKeyEvent false
                val delta = when (event.key) {
                    Key.DirectionLeft -> -1f
                    Key.DirectionRight -> 1f
                    else -> return@onKeyEvent false
                }
                update(state.seek(state.seconds + delta))
                true
            }
            .onFocusChanged { focused = it.isFocused }.focusable()
            .pointerInput(Unit) {
                detectTapGestures { scrub(it.x, size.width.toFloat()) }
            }
            .pointerInput(Unit) {
                detectHorizontalDragGestures { change, _ ->
                    change.consume()
                    scrub(change.position.x, size.width.toFloat())
                }
            },
    ) {
        val start = Offset(inset, size.height / 2f)
        val finish = Offset(size.width - inset, start.y)
        val thumb = start + (finish - start) * (state.seconds.toFloat() / end)
        val thickness = 5.dp.toPx()
        drawLine(Glass.Muted.copy(alpha = 0.46f), start, finish, thickness, StrokeCap.Round)
        drawLine(direction.action, start, thumb, thickness, StrokeCap.Round)
        drawCircle(Glass.Star, 9.dp.toPx(), thumb)
        if (focused) drawCircle(direction.action, 12.dp.toPx(), thumb, style = Stroke(2.dp.toPx()))
    }
}
