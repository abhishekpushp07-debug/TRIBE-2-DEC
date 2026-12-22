package dev.tribe.app.glass

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.changedToUp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import dev.tribe.app.R

@Composable
internal fun ConfirmationRail(direction: Direction, confirm: () -> Unit) {
    val view = LocalView.current
    var progress by remember { mutableFloatStateOf(0f) }
    // The equivalent button immediately below is the sole spoken confirmation action.
    Column(Modifier.clearAndSetSemantics {}.background(Glass.Scrim, RoundedCornerShape(24.dp)).padding(8.dp)) {
        BasicText(
            stringResource(R.string.paywall_slide),
            Modifier.fillMaxWidth().padding(bottom = 6.dp),
            style = Glass.Body.copy(textAlign = TextAlign.Center),
        )
        Canvas(
            Modifier.fillMaxWidth().background(direction.fill, CircleShape)
                .border(1.dp, direction.rim, CircleShape)
                .padding(4.dp).height(48.dp).pointerInput(direction) {
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        val width = size.width
                        val slide = ConfirmationSlide.start(down.position.x, width.toFloat(), size.height.toFloat())
                            ?: return@awaitEachGesture
                        try {
                            while (true) {
                                val change = awaitPointerEvent().changes.singleOrNull() ?: break
                                if (change.id != down.id || change.isConsumed || size.width != width) break
                                if (change.position.y !in 0f..size.height.toFloat()) break
                                val x = change.position.x
                                if (change.changedToUp()) {
                                    if (progress > 0f) {
                                        if (slide.finished(x)) confirm()
                                        else view.signal(Feedback.INCOMPLETE_SLIDE)
                                    }
                                    break
                                }
                                if (progress == 0f && x - down.position.x < viewConfiguration.touchSlop) continue
                                change.consume()
                                progress = slide.progress(x)
                            }
                        } finally {
                            progress = 0f
                        }
                    }
                },
        ) {
            val radius = size.height / 2
            val travel = size.width - size.height
            repeat(25) { index ->
                val x = radius + travel * index / 24
                val length = if (index % 4 == 0) 8.dp.toPx() else 4.dp.toPx()
                drawLine(Glass.Muted, Offset(x, radius - length), Offset(x, radius + length), 1.dp.toPx())
            }
            val knob = Offset(radius + progress * travel, radius)
            drawCircle(direction.action, radius, knob)
            drawCircle(Glass.Highlight, radius - 1.dp.toPx(), knob, style = Stroke(1.dp.toPx()))
            val tip = knob + Offset(4.dp.toPx(), 0f)
            for (dy in -6..6 step 12) {
                drawLine(Glass.Deep, knob + Offset((-2).dp.toPx(), dy.dp.toPx()), tip, 3.dp.toPx(), StrokeCap.Round)
            }
        }
    }
}
