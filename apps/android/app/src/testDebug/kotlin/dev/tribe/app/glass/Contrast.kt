package dev.tribe.app.glass

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.unit.TextUnit
import org.junit.Assert.assertTrue
import kotlin.math.ceil
import kotlin.math.floor

internal fun textMinimum(size: TextUnit) = if (size.isSp && size.value >= 24f) 3f else 4.5f

internal fun checkInk(ink: Color, surface: Color, name: String, minimum: Float = 4.5f) {
    require(surface.alpha == 1f) { "$name needs an opaque backdrop" }
    val text = ink.compositeOver(surface).luminance()
    val background = surface.luminance()
    val ratio = (maxOf(text, background) + 0.05f) / (minOf(text, background) + 0.05f)
    assertTrue("$name measured $ratio:1, minimum $minimum:1", ratio >= minimum)
}

// Round outward after each sRGB layer. A normal nearest-pixel blend can hide a marginal failure.
private fun Color.layerOver(base: Color, bright: Boolean): Color {
    fun channel(front: Float, back: Float): Int {
        val code = 255f * (front * alpha + back * (1f - alpha))
        return (if (bright) ceil(code) else floor(code)).toInt()
    }
    return Color(channel(red, base.red), channel(green, base.green), channel(blue, base.blue))
}

internal fun checkGlass(direction: Direction, action: Color = direction.action) {
    val id = direction.label
    val title = direction.display
    fun typeOn(surface: Color, name: String) {
        checkInk(Glass.Body.color, surface, "$id Body on $name")
        checkInk(Glass.Label.color, surface, "$id Label on $name")
        checkInk(title.color, surface, "$id Display on $name", textMinimum(title.fontSize))
    }
    for (bright in listOf(true, false)) {
        val region = if (bright) "bright" else "dark"
        val scrim = Glass.Scrim.layerOver(if (bright) Color.White else Color.Black, bright)
        val card = direction.fill.layerOver(scrim, bright)
        checkInk(action, card, "$id Club action label on $region card")
        typeOn(card, "$region card")
        typeOn(scrim, "$region scrim")
        checkInk(action, scrim, "$id guide Back on $region scrim")
        checkInk(Glass.Muted, scrim, "$id inactive tab on $region scrim")
        checkInk(Glass.Star, card, "$id active tab on $region card")
    }
    val row = direction.fill.compositeOver(Glass.Deep)
    typeOn(row, "guide panel and selected picker row")
    typeOn(Glass.Deep, "solid sheet")
    checkInk(action, row, "$id guide action on panel")
    checkInk(action, Glass.Deep, "$id picker action on sheet")
    checkInk(Glass.Deep, action, "$id Deep on primary button")
    checkInk(Glass.Warm, Glass.Deep, "$id liked heart on solid chip", 3f)
}
