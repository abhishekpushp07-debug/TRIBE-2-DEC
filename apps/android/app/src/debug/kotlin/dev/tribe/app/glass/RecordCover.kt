package dev.tribe.app.glass

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import kotlin.math.cos
import kotlin.math.sin

/** A grooved disc, with a band of rhythm marks printed around the label. */
internal fun Modifier.recordCover(direction: Direction): Modifier = drawWithCache {
    val radius = size.minDimension * 0.445f
    val bright = direction.action
    val light = Glass.Star.copy(alpha = 0.40f)
    val vinyl = Brush.sweepGradient(
        listOf(Glass.Void, Glass.Nebula, Glass.Deep, bright.copy(alpha = 0.35f), Glass.Void,
            Glass.Deep, Glass.Nebula, Glass.Void, Glass.Void),
    )
    val label = Brush.linearGradient(listOf(bright, Glass.Cloud, bright))
    val grooves = Stroke(width = 0.6.dp.toPx())
    val dots = List(48) { i ->
        val angle = (i * Math.PI / 24).toFloat()
        Offset(cos(angle), sin(angle))
    }
    onDrawBehind {
        drawCircle(Glass.Void, radius)
        drawCircle(vinyl, radius)
        drawCircle(light, radius, style = grooves)
        repeat(12) { index ->
            drawCircle(Glass.Highlight, radius * (0.52f + index * 0.038f), style = grooves, alpha = 0.46f)
        }
        drawCircle(label, radius * 0.44f)
        dots.forEachIndexed { i, unit ->
            val start = if (i % 4 == 0) 0.25f else 0.33f
            drawLine(Glass.Deep, center + unit * (radius * start), center + unit * (radius * 0.38f),
                strokeWidth = 1.4.dp.toPx(), cap = StrokeCap.Round)
        }
        drawCircle(Glass.Void, radius * 0.065f)
        drawCircle(Glass.Star, radius * 0.035f)
    }
}
