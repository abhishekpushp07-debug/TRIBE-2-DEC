package dev.tribe.app.ui

import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toSize

/** The ring of the keyboard focus, with a gap, so that it differs from "chosen". It scrolls into view with its control. */
@Composable
internal fun Modifier.focusRing(corner: Dp? = null): Modifier {
    var focused by remember { mutableStateOf(false) }
    var bounds by remember { mutableStateOf(IntSize.Zero) }
    val requester = remember { BringIntoViewRequester() }
    val margin = with(LocalDensity.current) { 4.dp.toPx() }
    LaunchedEffect(focused, bounds, margin) {
        if (focused && bounds != IntSize.Zero) {
            requester.bringIntoView(Rect(Offset.Zero, bounds.toSize()).inflate(margin))
        }
    }
    val colour = Galaxy.star
    return bringIntoViewRequester(requester)
        .onSizeChanged { bounds = it }
        .onFocusChanged { focused = it.isFocused }
        .drawBehind {
            if (!focused) return@drawBehind
            val gap = 3.dp.toPx()
            drawRoundRect(
                color = colour,
                topLeft = Offset(-gap, -gap),
                size = Size(size.width + 2 * gap, size.height + 2 * gap),
                cornerRadius = CornerRadius((corner?.toPx() ?: (size.minDimension / 2)) + gap),
                style = Stroke(2.dp.toPx()),
            )
        }
}
