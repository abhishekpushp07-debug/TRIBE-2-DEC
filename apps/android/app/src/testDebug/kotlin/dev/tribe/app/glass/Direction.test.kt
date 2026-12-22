package dev.tribe.app.glass

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertTrue
import org.junit.Test

class DirectionTest {
    @Test
    fun readableAcrossAllDirections() {
        val brightestScrim = Glass.Scrim.compositeOver(Color.White)
        for (direction in Direction.entries) {
            val panel = direction.fill.compositeOver(brightestScrim)
            checkInk(direction.display.color, panel, direction.label)
            checkInk(Glass.Body.color, panel, direction.label)
            checkInk(Glass.Label.color, panel, direction.label)
            checkInk(direction.action, Glass.Deep, direction.label)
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
            for (mark in listOf(Glass.Muted, direction.action)) {
                val contrast = (mark.luminance() + 0.05f) / (panel.luminance() + 0.05f)
                assertTrue("${direction.label} lesson mark $contrast", contrast >= 3f)
            }
        }
    }

    @Test
    fun screenOutlineContrastsWithRowAndSheet() {
        for (direction in Direction.entries) {
            val row = direction.fill.compositeOver(Glass.Deep)
            for (surface in listOf(row, Glass.Deep)) {
                val contrast = (direction.action.luminance() + 0.05f) / (surface.luminance() + 0.05f)
                assertTrue("${direction.label} screen outline $contrast", contrast >= 3f)
            }
        }
    }

    private fun checkInk(light: Color, dark: Color, label: String) {
        val ratio = (light.luminance() + 0.05f) / (dark.luminance() + 0.05f)
        assertTrue("$label contrast is $ratio", ratio >= 4.5f)
    }
}
