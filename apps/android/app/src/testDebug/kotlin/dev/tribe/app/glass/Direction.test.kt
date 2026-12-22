package dev.tribe.app.glass

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class DirectionTest {
    @Test
    fun readableAcrossAllDirections() {
        val brightestScrim = Glass.Scrim.compositeOver(Color.White)
        for (direction in Direction.entries) {
            val panel = direction.fill.compositeOver(brightestScrim)
            checkInk(direction.display.color, panel, "${direction.label} Display on bright card")
            checkInk(Glass.Body.color, panel, "${direction.label} Body on bright card")
            checkInk(Glass.Label.color, panel, "${direction.label} Label on bright card")
            checkInk(direction.action, Glass.Deep, "${direction.label} action on sheet")
        }
    }

    @Test
    fun textSupportsBothScripts() {
        val styles = Direction.entries.map { it.display } + listOf(Glass.Body, Glass.Label)
        for (style in styles) {
            assertTrue(style.fontSize.value > 0f)
            assertTrue(style.lineHeight.value >= style.fontSize.value * 1.5f)
        }
    }

    @Test
    fun lessonMarksRemainDistinctOnTheBrightestPanel() {
        val scrim = Glass.Scrim.compositeOver(Color.White)
        for (direction in Direction.entries) {
            val panel = direction.fill.compositeOver(scrim)
            checkInk(Glass.Muted, panel, "${direction.label} pending lesson outline on card", 3f)
            checkInk(direction.action, panel, "${direction.label} completed lesson on card", 3f)
        }
    }

    @Test
    fun screenOutlineContrastsWithRowAndSheet() {
        for (direction in Direction.entries) {
            val row = direction.fill.compositeOver(Glass.Deep)
            checkInk(direction.action, row, "${direction.label} selection outline on picker row", 3f)
            checkInk(direction.action, Glass.Deep, "${direction.label} selection outline on sheet", 3f)
        }
    }

    @Test
    fun fadingInkCanFailEvenWhenTheSolidInkPasses() {
        checkInk(Color.White, Color.Black, "solid label")
        assertThrows(AssertionError::class.java) {
            checkInk(Color.White.copy(alpha = 0.20f), Color.Black, "faded label")
        }
    }

    @Test
    fun darkInkOnWhiteIsAsLegibleAsWhiteOnBlack() {
        checkInk(Color.Black, Color.White, "dark label on white")
    }
}
