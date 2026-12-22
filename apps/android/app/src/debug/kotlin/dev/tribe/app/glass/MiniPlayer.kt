package dev.tribe.app.glass

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.changedToUp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.tribe.app.R

@Composable
internal fun MiniPlayer(direction: Direction, state: PlayerState, open: () -> Unit, dismiss: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().swipeCard(direction, dismiss).padding(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            Modifier.weight(1f).heightIn(min = 48.dp).clickable(role = Role.Button, onClick = open),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (LocalDensity.current.fontScale <= 1.3f) {
                Box(Modifier.size(48.dp).clip(RoundedCornerShape(12.dp)).episodeCover(direction))
            }
            Column {
                BasicText(stringResource(R.string.mini_open), style = Glass.Body)
                BasicText(
                    stringResource(R.string.mini_paused, state.seconds, state.speed.factor),
                    style = Glass.Label,
                )
            }
        }
        val close = stringResource(R.string.mini_dismiss)
        Canvas(
            Modifier.size(48.dp).clip(CircleShape).background(Glass.Deep)
                .clickable(role = Role.Button, onClick = dismiss)
                .semantics { contentDescription = close }.padding(16.dp),
        ) {
            val line = 2.dp.toPx()
            drawLine(direction.action, Offset.Zero, Offset(size.width, size.height), line, StrokeCap.Round)
            drawLine(direction.action, Offset(size.width, 0f), Offset(0f, size.height), line, StrokeCap.Round)
        }
    }
}

@Composable
private fun Modifier.swipeCard(direction: Direction, dismiss: () -> Unit): Modifier {
    val shape = RoundedCornerShape(20.dp)
    val closeCard by rememberUpdatedState(dismiss)
    var swipe by remember { mutableStateOf(MiniSwipe.TAP) }
    val ready = swipe == MiniSwipe.READY
    return clip(shape).background(Glass.Scrim).background(direction.fill)
        .border(if (ready) 2.dp else 1.dp, if (ready) direction.action else direction.rim, shape)
        .pointerInput(Unit) {
            awaitEachGesture {
                val down = awaitFirstDown(pass = PointerEventPass.Initial)
                val bounds = size
                try {
                    while (true) {
                        val event = awaitPointerEvent(PointerEventPass.Initial)
                        val change = event.changes.singleOrNull()
                        if (change == null || change.id != down.id || change.isConsumed || size != bounds) {
                            event.changes.forEach { it.consume() }
                            break
                        }
                        val delta = change.position - down.position
                        val dragged = swipe == MiniSwipe.DRAG || swipe == MiniSwipe.READY
                        val up = change.changedToUp()
                        swipe = swipe.move(delta.x, delta.y, bounds.width, bounds.height, viewConfiguration.touchSlop)
                        // Let vertical motion pass through. Once over slop, never dispatch a child tap.
                        if (swipe != MiniSwipe.TAP && (swipe != MiniSwipe.CANCELLED || up)) change.consume()
                        if (up) {
                            if (dragged && swipe == MiniSwipe.READY) closeCard()
                            break
                        }
                    }
                } finally {
                    swipe = MiniSwipe.TAP
                }
            }
        }
}
