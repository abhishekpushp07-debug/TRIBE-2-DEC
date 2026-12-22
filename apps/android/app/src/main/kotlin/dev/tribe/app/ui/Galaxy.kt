package dev.tribe.app.ui

import androidx.annotation.VisibleForTesting
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontSynthesis
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Night Calm, the one look of the app: every colour, size and corner stands here and nowhere else. A value has the name of
 * its work, not of its colour. Read it as `Galaxy.action`.
 */
internal data class Tokens(
    /** Behind everything, from the deepest to the light of the sky. */
    val void: Color = Color(0xFF05060F),
    val deep: Color = Color(0xFF0A0D24),
    val nebula: Color = Color(0xFF1B1F4B),
    /** Text to read, and text beside it. */
    val star: Color = Color(0xFFF5F7FF),
    val muted: Color = Color(0xFFB7C3E8),
    /** The one thing to do on a page. */
    val action: Color = Color(0xFF64C5FC),
    /** A like, a premiere, something running now. */
    val warm: Color = Color(0xFFFCA3A4),
    /** An outline that must be seen: a field, an empty star, a focus. */
    val line: Color = Color(0xFFB7CAFA),
    /** Glass: a tint and a rim over the sky, never a live blur. */
    val glass: Color = Color(0x14B7CAFA),
    val rim: Color = Color(0x2EFFFFFF),
    /** Under words that lie over a picture or a video. */
    val scrim: Color = Color(0xE00A0D24),

    val gap: Dp = 8.dp,
    val space: Dp = 16.dp,
    val wide: Dp = 24.dp,
    /** The smallest side of anything that a finger touches. */
    val touch: Dp = 48.dp,
    val hairline: Dp = 1.dp,
    /** A line of text gets no longer than this on a wide screen. */
    val readable: Dp = 640.dp,

    val card: Shape = RoundedCornerShape(12.dp),
    val sheet: Shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
    val pill: Shape = CircleShape,

    val title: TextStyle = BASE.copy(fontSize = 26.sp, lineHeight = 39.sp, fontWeight = FontWeight.Medium),
    val heading: TextStyle = BASE.copy(fontSize = 20.sp, lineHeight = 30.sp, fontWeight = FontWeight.Medium),
    val body: TextStyle = BASE,
    val label: TextStyle = BASE.copy(fontSize = 14.sp, lineHeight = 21.sp),
)

/** A line is at least one and a half times its letters, so that no vowel sign of Hindi is cut. */
private val BASE = TextStyle(
    fontSize = 16.sp,
    lineHeight = 24.sp,
    fontFamily = FontFamily.SansSerif,
    fontSynthesis = FontSynthesis.None,
)

/** The look of now. Only a test ever puts another one here. */
internal var Galaxy: Tokens by mutableStateOf(Tokens())
    @VisibleForTesting set
