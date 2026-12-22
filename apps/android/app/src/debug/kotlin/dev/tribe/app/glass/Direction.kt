package dev.tribe.app.glass

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontSynthesis
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/** Debug comparison only. The app has its own colours in `ui/Galaxy.kt`. */
internal object Glass {
    val Void = Color(0xFF05060F)
    val Deep = Color(0xFF0A0D24)
    val Nebula = Color(0xFF1B1F4B)
    val Star = Color(0xFFF5F7FF)
    val Muted = Color(0xFFB7C3E8)
    val Warm = Color(0xFFFCA3A4)
    val Cloud = Color(0xFFB7CAFA)
    val Blue = Color(0xFF59BEFD)
    val Sky = Color(0xFF64C5FC)
    val Ocean = Color(0xFF489EF4)
    val Dawn = Color(0xFFFDD2C7)
    val Lilac = Color(0xFFE4C3EA)
    val Rose = Color(0xFFE78DA5)
    val Mist = Color(0xFF6F96F0)
    val Beam = Color(0xFF628DEC)
    val Violet = Color(0xFF626ACE)
    val Indigo = Color(0xFF4854B7)
    val Highlight = Color.White.copy(alpha = 0.30f)
    val Scrim = Deep.copy(alpha = 0.88f)

    // Use the native script fallback until the 2K font comparison.
    val Body = TextStyle(
        color = Star,
        fontSize = 16.sp,
        lineHeight = 24.sp,
        fontFamily = FontFamily.SansSerif,
        fontSynthesis = FontSynthesis.None,
    )
    val Label = Body.copy(color = Muted, fontSize = 14.sp, lineHeight = 21.sp)
}

internal enum class Direction(
    val label: String,
    val action: Color,
    fillPercent: Int,
    rimPercent: Int,
    titleSp: Int,
    weight: FontWeight,
) {
    ASTRA("Astra Tribe", Glass.Blue, 12, 22, 28, FontWeight.SemiBold),
    TIDAL("Tidal Nebula", Glass.Sky, 10, 20, 30, FontWeight.Medium),
    DUNE("Dune Aurora", Glass.Blue, 14, 22, 30, FontWeight.SemiBold),
    NIGHT("Night Calm", Glass.Sky, 8, 18, 26, FontWeight.Medium),
    STAGE("Stage Light", Glass.Blue, 12, 24, 32, FontWeight.SemiBold),
    FILM("Film Grain", Glass.Sky, 10, 18, 28, FontWeight.Medium),
    BLOOM("Bloom", Glass.Blue, 14, 24, 30, FontWeight.Medium),
    WARM("Warm Studio", Glass.Sky, 13, 20, 28, FontWeight.SemiBold),
    STICKER("Sticker Galaxy", Glass.Blue, 12, 24, 30, FontWeight.SemiBold),
    VELOCITY("Velocity", Glass.Sky, 9, 20, 26, FontWeight.SemiBold);

    val fill = Glass.Cloud.copy(alpha = fillPercent / 100f)
    val rim = Color.White.copy(alpha = rimPercent / 100f)
    val display = Glass.Body.copy(
        fontSize = titleSp.sp,
        lineHeight = (titleSp * 1.5f).sp,
        fontWeight = weight,
    )
}
