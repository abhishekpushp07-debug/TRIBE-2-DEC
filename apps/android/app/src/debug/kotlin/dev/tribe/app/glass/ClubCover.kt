package dev.tribe.app.glass

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.center
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.unit.dp

/** Two studio planets in a shared orbit. No frame callback or image asset. */
internal fun Modifier.clubCover(direction: Direction): Modifier = drawWithCache {
    val scale = minOf(size.width / 2.26f, size.height)
    if (scale <= 0f) return@drawWithCache onDrawBehind {}
    val center = size.center
    val near = center - Offset(scale * 0.21f, scale * 0.026f)
    val far = center + Offset(scale * 0.47f, -scale * 0.16f)
    val unit = scale * 0.32f
    val ring = Size(scale * 1.78f, scale * 0.43f)
    val origin = center - Offset(ring.width / 2f, ring.height / 2f)
    fun planet(at: Offset, radius: Float, color: Color) = Brush.radialGradient(
        listOf(Glass.Star, color, Glass.Nebula, Glass.Void),
        center = at - Offset(radius * 0.43f, radius * 0.62f),
        radius = radius * 1.68f,
    )
    val blue = planet(near, unit, direction.action)
    val sunrise = planet(far, unit * 0.49f, Glass.Warm)
    val track = Stroke(width = 1.dp.toPx())
    val halo = Brush.radialGradient(
        listOf(direction.action.copy(alpha = 0.28f), Color.Transparent),
        center = near,
        radius = unit * 1.57f,
    )
    onDrawBehind {
        drawCircle(halo, unit * 1.57f, near)
        rotate(-17f, center) {
            drawOval(direction.rim, origin, ring, style = track)
        }
        drawCircle(blue, unit, near)
        drawCircle(direction.rim, unit, near, style = track)
        drawCircle(sunrise, unit * 0.49f, far)
        drawCircle(direction.rim, unit * 0.49f, far, style = track)
        rotate(-17f, center) {
            drawArc(Glass.Cloud, 0f, 180f, false, origin, ring, style = track)
            drawCircle(Glass.Star, 2.5.dp.toPx(), center + Offset(ring.width * 0.5f, 0f))
        }
    }
}
