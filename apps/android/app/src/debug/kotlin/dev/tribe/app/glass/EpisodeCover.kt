package dev.tribe.app.glass

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.layer.drawLayer
import kotlin.random.Random

/** Original still for After the rain. Scale the same horizon for tiles and the full frame. */
internal fun Modifier.episodeCover(direction: Direction): Modifier = drawWithCache {
    if (size.minDimension <= 0f) return@drawWithCache onDrawBehind {}
    val frame = obtainGraphicsLayer()
    frame.record { afterRain(direction) }
    onDrawBehind { drawLayer(frame) }
}

private fun DrawScope.afterRain(direction: Direction) {
    val w = size.width
    val h = size.height
    val random = Random(18)
    val sun = Offset(w * 0.67f, h * 0.41f)
    val radius = size.minDimension * 0.135f
    val shore = h * 0.64f
    drawRect(
        Brush.verticalGradient(
            0f to Glass.Nebula, 0.25f to Glass.Indigo, 0.46f to Glass.Rose,
            0.62f to Glass.Dawn, 0.64f to Glass.Lilac, 0.78f to Glass.Indigo, 1f to Glass.Deep,
        ),
    )
    drawCircle(
        Brush.radialGradient(listOf(Glass.Dawn, Glass.Warm.copy(alpha = 0f)), sun, radius * 2.8f),
        radius * 2.8f, sun,
    )
    drawCircle(Glass.Dawn, radius, sun)
    repeat(24) {
        val start = Offset(random.nextFloat() * w, h * (0.08f + random.nextFloat() * 0.32f))
        drawLine(Glass.Cloud, start, start + Offset(w * random.nextFloat() * 0.19f, 0f), h * 0.004f, alpha = 0.2f)
    }
    fun ridge(color: Color, base: Float, vararg peaks: Float) {
        val outline = Path().apply {
            moveTo(0f, base * h)
            peaks.forEachIndexed { i, y -> lineTo(i * w / peaks.lastIndex, y * h) }
            lineTo(w, base * h)
            close()
        }
        drawPath(outline, color)
    }
    ridge(Glass.Violet, 0.64f, 0.38f, 0.42f, 0.35f, 0.47f, 0.41f, 0.55f, 0.48f, 0.52f, 0.41f, 0.37f)
    ridge(Glass.Indigo, 0.64f, 0.35f, 0.53f, 0.48f, 0.57f, 0.56f, 0.61f, 0.52f, 0.46f)
    ridge(Glass.Nebula, 0.64f, 0.5f, 0.55f, 0.59f, 0.61f, 0.64f, 0.64f, 0.61f, 0.56f, 0.4f)
    repeat(120) { i ->
        val t = random.nextFloat()
        val light = i % 3 == 0
        val x = if (light) sun.x + (random.nextFloat() - 0.5f) * radius * (1.2f + t) else random.nextFloat() * w
        val half = w * (0.006f + 0.035f * random.nextFloat()) * (0.4f + t)
        val y = shore + t * (h - shore)
        drawLine(
            if (light) Glass.Dawn else direction.action,
            Offset(x - half, y), Offset(x + half, y), h * 0.006f,
            alpha = if (light) 0.78f - t * 0.48f else 0.3f,
        )
    }
    // A small sail cuts across the light on the lake.
    val mast = Offset(w * 0.54f, h * 0.79f)
    val scale = size.minDimension * 0.17f
    val sail = Path().apply {
        moveTo(mast.x, mast.y)
        lineTo(mast.x, mast.y - scale)
        lineTo(mast.x - scale * 0.49f, mast.y)
        close()
    }
    drawPath(sail, Glass.Dawn)
    drawLine(Glass.Deep, mast.copy(y = mast.y - scale), mast, scale * 0.04f)
    drawLine(Glass.Deep, mast - Offset(scale * 0.6f, 0f), mast + Offset(scale * 0.35f, 0f), scale * 0.12f)
    ridge(Glass.Deep, 1f, 0.7f, 0.8f, 0.86f, 0.98f, 1f, 1f, 0.91f, 0.85f, 0.72f)
    repeat(32) { i ->
        val edge = random.nextFloat() * 0.3f
        val base = Offset(w * (if (i % 2 == 0) edge else 1f - edge), h * (0.78f + edge * 0.68f))
        val tree = h * (0.48f - edge) * (0.40f + random.nextFloat() * 0.6f)
        val pine = Path().apply {
            moveTo(base.x, base.y - tree)
            lineTo(base.x - tree * 0.17f, base.y)
            lineTo(base.x + tree * 0.17f, base.y)
            close()
        }
        drawPath(pine, Glass.Deep)
    }
}
