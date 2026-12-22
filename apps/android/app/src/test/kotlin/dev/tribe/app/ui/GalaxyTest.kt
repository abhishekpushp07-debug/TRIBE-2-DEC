package dev.tribe.app.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertTrue
import org.junit.Test

class GalaxyTest {
    private val look = Tokens()
    private val sky = listOf(look.void, look.deep, look.nebula)
    private val grounds = sky + sky.map { look.glass.compositeOver(it) } +
        listOf(Color.White, Color.Black, look.nebula).map { look.scrim.compositeOver(it) }

    private fun contrast(ink: Color, ground: Color): Float {
        val (light, dark) = listOf(ink.luminance(), ground.luminance()).sortedDescending()
        return (light + 0.05f) / (dark + 0.05f)
    }

    private fun holds(names: Map<String, Color>, least: Float, grounds: List<Color>) {
        for ((name, ink) in names) for (ground in grounds) {
            val reached = contrast(ink, ground)
            assertTrue("$name reaches only $reached to 1 on $ground", reached >= least)
        }
    }

    @Test
    fun textReachesFourAndAHalfToOneOnTheSkyOnGlassAndOverAnyPicture() = holds(
        mapOf("star" to look.star, "muted" to look.muted, "action" to look.action, "warm" to look.warm),
        4.5f,
        grounds,
    )

    @Test
    fun theWordOnTheOneThingToDoCanBeRead() = holds(mapOf("void" to look.void), 4.5f, listOf(look.action, look.warm))

    @Test
    fun anOutlineThatMustBeSeenReachesThreeToOne() = holds(mapOf("line" to look.line), 3f, grounds)

    @Test
    fun noVowelSignOfHindiIsCut() {
        for (style in listOf(look.title, look.heading, look.body, look.label)) {
            assertTrue("$style", style.lineHeight.value >= 1.5f * style.fontSize.value)
        }
    }
}
