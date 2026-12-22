package dev.tribe.app.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.unit.dp
import kotlin.random.Random

private const val STARS = 84

/** The still night behind every page: one light and a few stars. It draws once and never again. */
@Composable
internal fun Modifier.nightSky(): Modifier {
    val look = Galaxy
    return drawWithCache {
        val sky = Brush.radialGradient(
            listOf(look.nebula, look.deep, look.void),
            center = Offset(size.width * 0.74f, size.height * 0.23f),
            radius = size.maxDimension * 0.85f,
        )
        // Always the same stars.
        val chance = Random(18)
        val stars = List(STARS) { Offset(chance.nextFloat() * size.width, chance.nextFloat() * size.height) }
        onDrawBehind {
            drawRect(sky)
            stars.forEachIndexed { i, star -> drawCircle(look.line, (0.4f + i % 4 * 0.14f).dp.toPx(), star, 0.45f) }
        }
    }
}
