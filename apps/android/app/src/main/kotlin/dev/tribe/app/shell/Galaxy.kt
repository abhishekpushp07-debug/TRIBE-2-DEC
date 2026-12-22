package dev.tribe.app.shell

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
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
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toSize
import kotlin.random.Random

/** Provisional static tier. All sky and glass colours come from Galaxy Glass §4. */
internal object Galaxy {
    val Void = Color(0xFF05060F)
    val Deep = Color(0xFF0A0D24)
    val Nebula = Color(0xFF1B1F4B)
    val Cloud = Color(0xFFB7CAFA)
    val Blue = Color(0xFF59BEFD)
    val Sunrise = Color(0xFFFCA3A4)
    val Star = Color(0xFFF5F7FF)
    val Muted = Color(0xFFB7C3E8)
    const val GlassAlpha = 0.12f
    val Glass = Cloud.copy(alpha = GlassAlpha)
    val Rim = Color.White.copy(alpha = 0.22f)
}

internal fun Modifier.nightSky(): Modifier = drawWithCache {
    val light = Offset(size.width * 0.74f, size.height * 0.23f)
    val sky = Brush.radialGradient(
        listOf(Galaxy.Nebula, Galaxy.Deep, Galaxy.Void),
        center = light,
        radius = size.maxDimension * 0.85f,
    )
    val random = Random(18)
    val stars = List(84) { Offset(random.nextFloat() * size.width, random.nextFloat() * size.height) }
    onDrawBehind {
        drawRect(sky)
        stars.forEachIndexed { index, point ->
            drawCircle(Galaxy.Cloud, (0.4f + index % 4 * 0.14f).dp.toPx(), point, alpha = 0.45f)
        }
    }
}

@Composable
internal fun Orbit(modifier: Modifier = Modifier) {
    Canvas(modifier.size(width = 180.dp, height = 144.dp)) {
        val radius = size.minDimension * 0.3f
        val light = center - Offset(radius * 0.48f, radius * 0.7f)
        val planet = Brush.radialGradient(
            listOf(Galaxy.Star, Galaxy.Blue, Galaxy.Nebula, Galaxy.Void),
            center = light,
            radius = radius * 1.8f,
        )
        val bounds = Size(radius * 3.7f, radius * 0.95f)
        val start = center - Offset(bounds.width / 2, bounds.height / 2)
        val rim = Stroke(width = 1.dp.toPx())
        rotate(-25f) {
            drawOval(Galaxy.Rim, start, bounds, style = rim)
            drawCircle(planet, radius)
            drawCircle(Galaxy.Rim, radius, style = rim)
            drawArc(Galaxy.Cloud, 0f, 180f, false, start, bounds, style = rim)
            drawCircle(Galaxy.Sunrise, 4.dp.toPx(), center + Offset(bounds.width / 2, 0f))
        }
    }
}

/** Leave a gap around the control so focus and the selected radio stay distinct. */
@Composable
internal fun Modifier.focusOutline(corner: Dp? = null): Modifier {
    var focused by remember { mutableStateOf(false) }
    var bounds by remember { mutableStateOf(IntSize.Zero) }
    val requester = remember { BringIntoViewRequester() }
    val margin = with(LocalDensity.current) { 4.dp.toPx() }
    LaunchedEffect(focused, bounds, margin) {
        if (focused && bounds != IntSize.Zero) {
            requester.bringIntoView(Rect(Offset.Zero, bounds.toSize()).inflate(margin))
        }
    }
    return bringIntoViewRequester(requester)
        .onSizeChanged { bounds = it }
        .onFocusChanged { focused = it.isFocused }
        .drawBehind {
            if (focused) {
                val offset = 3.dp.toPx()
                val radius = (corner?.toPx() ?: size.minDimension / 2) + offset
                drawRoundRect(
                    color = Galaxy.Star,
                    topLeft = Offset(-offset, -offset),
                    size = Size(size.width + 2 * offset, size.height + 2 * offset),
                    cornerRadius = CornerRadius(radius),
                    style = Stroke(2.dp.toPx()),
                )
            }
        }
}
