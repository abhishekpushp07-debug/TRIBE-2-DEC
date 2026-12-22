package dev.tribe.app.glass

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PointMode
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.unit.dp
import kotlin.random.Random

/** Record the still sky once. Compose owns the layer and releases it when the cache changes. */
internal fun Modifier.galaxy(direction: Direction): Modifier = drawWithCache {
    if (size.minDimension <= 0f) return@drawWithCache onDrawBehind {}
    val sky = obtainGraphicsLayer()
    sky.record { paintSky(direction) }
    onDrawBehind { drawLayer(sky) }
}

private fun DrawScope.paintSky(direction: Direction) {
    drawRect(Brush.verticalGradient(listOf(Glass.Deep, Glass.Void)))
    val random = Random(18)
    when (direction) {
        Direction.ASTRA -> {
            wash(Glass.Indigo, 0.36f, 0.74f, 0.23f, 0.95f)
            wash(Glass.Blue, 0.17f, 0.74f, 0.23f, 0.32f)
            stars(random, 84)
        }
        Direction.TIDAL -> {
            wave(0.28f)
            wave(0.44f)
        }
        Direction.DUNE -> {
            wash(Glass.Violet, 0.30f, 0.5f, 0.68f, 0.95f)
            horizon(Glass.Warm, 0.16f)
        }
        Direction.NIGHT -> {
            wash(Glass.Indigo, 0.12f, 0.92f, 0.88f, 0.7f)
            stars(random, 18, alpha = 0.25f)
        }
        Direction.STAGE -> {
            spotlight(0.22f)
            spotlight(0.78f)
        }
        Direction.FILM -> {
            horizon(Glass.Indigo, 0.18f)
            val grain = List(1600) { Offset(random.nextFloat() * size.width, random.nextFloat() * size.height) }
            drawPoints(grain, PointMode.Points, Glass.Cloud, strokeWidth = 0.7.dp.toPx(), alpha = 0.10f)
        }
        Direction.BLOOM -> {
            wash(Glass.Lilac, 0.12f, 0.62f, 0.21f, 0.46f)
            wash(Glass.Rose, 0.10f, 0.87f, 0.24f, 0.44f)
            wash(Glass.Lilac, 0.12f, 0.73f, 0.35f, 0.39f)
        }
        Direction.WARM -> {
            wash(Glass.Dawn, 0.14f, 0.32f, 0.62f, 0.68f)
            stars(random, 32, height = 0.45f)
        }
        Direction.STICKER -> {
            wash(Glass.Mist, 0.24f, 0.7f, 0.32f, 0.75f)
            orbit(0.12f, 0.22f, -25f)
            orbit(0.88f, 0.66f, 25f)
        }
        Direction.VELOCITY -> {
            wash(Glass.Beam, 0.28f, 0.35f, 0.48f, 0.8f)
            trails(random)
        }
    }
}

private fun DrawScope.wash(color: Color, alpha: Float, x: Float, y: Float, radius: Float) {
    drawRect(
        Brush.radialGradient(
            listOf(color.copy(alpha = alpha), color.copy(alpha = 0f)),
            center = Offset(x * size.width, y * size.height),
            radius = size.minDimension * radius,
        ),
    )
}

private fun DrawScope.stars(random: Random, count: Int, height: Float = 1f, alpha: Float = 0.45f) {
    repeat(count) { index ->
        val center = Offset(random.nextFloat() * size.width, random.nextFloat() * size.height * height)
        drawCircle(Glass.Cloud, (0.4f + index % 4 * 0.14f).dp.toPx(), center, alpha = alpha)
    }
}

private fun DrawScope.wave(top: Float) {
    val w = size.width
    val y = top * size.height
    val amplitude = 0.14f * size.height
    val band = Path().apply {
        moveTo(0f, y)
        cubicTo(0.28f * w, y - amplitude, 0.7f * w, y + amplitude, w, y)
        lineTo(w, y + amplitude)
        lineTo(0f, y + amplitude)
        close()
    }
    drawPath(band, fade(Glass.Ocean, y - amplitude * 0.3f, y + amplitude), alpha = 0.25f)
}

private fun DrawScope.horizon(color: Color, alpha: Float) {
    val y = size.height * 0.78f
    drawOval(
        fade(color, y, size.height),
        topLeft = Offset(-size.width * 0.25f, y),
        size = Size(size.width * 1.5f, size.height * 0.44f),
        alpha = alpha,
    )
}

private fun DrawScope.spotlight(x: Float) {
    val end = size.height * 0.66f
    val cone = Path().apply {
        moveTo(size.width * x, 0f)
        lineTo(size.width * 0.29f, end)
        lineTo(size.width * 0.71f, end)
        close()
    }
    drawPath(cone, fade(Glass.Beam, 0f, end), alpha = 0.24f)
}

private fun fade(color: Color, start: Float, end: Float) =
    Brush.verticalGradient(listOf(color, color.copy(alpha = 0f)), startY = start, endY = end)

private fun DrawScope.orbit(x: Float, y: Float, angle: Float) {
    val origin = Offset(size.width * x, size.height * y)
    val radius = size.minDimension * 0.045f
    val stroke = Stroke(1.5.dp.toPx())
    drawCircle(Glass.Void, radius, origin)
    drawCircle(Glass.Highlight, radius, origin, style = stroke)
    rotate(angle, origin) {
        drawOval(
            Glass.Highlight,
            topLeft = origin - Offset(1.8f * radius, 0.4f * radius),
            size = Size(3.6f * radius, 0.8f * radius),
            style = stroke,
        )
    }
}

private fun DrawScope.trails(random: Random) {
    val axis = Offset(0.9063f, -0.4226f) // 25 degrees above horizontal
    repeat(24) {
        val start = Offset(random.nextFloat() * size.width, random.nextFloat() * size.height)
        val end = start + axis * random.nextInt(4, 15).dp.toPx()
        drawLine(Glass.Highlight, start, end, strokeWidth = 0.8.dp.toPx())
    }
}
