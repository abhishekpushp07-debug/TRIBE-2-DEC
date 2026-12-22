package dev.tribe.app.ui

import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import dev.tribe.app.R

/** What can stand on the card of an episode or a drama. */
internal enum class Mark(@StringRes val word: Int) {
    FREE(R.string.ui_mark_free),
    LOCKED(R.string.ui_mark_locked),
    WATCHED(R.string.ui_mark_watched),
    NEW(R.string.ui_mark_new),
    SOON(R.string.ui_mark_soon),
    GONE(R.string.ui_mark_gone),
}

/** A [mark] as a word and a shape, never by its colour alone, readable over any picture. */
@Composable
internal fun MarkTag(mark: Mark, modifier: Modifier = Modifier) = Row(
    modifier
        .background(Galaxy.scrim, Galaxy.pill)
        .border(Galaxy.hairline, Galaxy.rim, Galaxy.pill)
        .padding(horizontal = Galaxy.gap, vertical = 2.dp),
    Arrangement.spacedBy(6.dp),
    Alignment.CenterVertically,
) {
    val ink = if (mark == Mark.FREE || mark == Mark.NEW) Galaxy.action else Galaxy.star
    Box(Modifier.size(10.dp).drawBehind { shape(mark, ink) })
    Text(mark.word, style = Galaxy.label)
}

private fun DrawScope.shape(mark: Mark, ink: Color) {
    val line = Stroke(1.5.dp.toPx(), cap = StrokeCap.Round)
    val (w, h) = size
    when (mark) {
        Mark.FREE -> drawCircle(ink)
        Mark.LOCKED -> {
            drawArc(ink, 180f, 180f, false, Offset(w * 0.25f, line.width / 2), Size(w * 0.5f, h * 0.7f), style = line)
            drawRect(ink, Offset(w * 0.1f, h * 0.45f), Size(w * 0.8f, h * 0.55f))
        }
        Mark.WATCHED -> {
            drawLine(ink, Offset(w * 0.1f, h * 0.55f), Offset(w * 0.4f, h * 0.85f), line.width, StrokeCap.Round)
            drawLine(ink, Offset(w * 0.4f, h * 0.85f), Offset(w * 0.95f, h * 0.15f), line.width, StrokeCap.Round)
        }
        Mark.NEW -> {
            drawLine(ink, Offset(w / 2, 0f), Offset(w / 2, h), line.width, StrokeCap.Round)
            drawLine(ink, Offset(0f, h / 2), Offset(w, h / 2), line.width, StrokeCap.Round)
        }
        Mark.SOON -> {
            drawCircle(ink, style = line)
            drawLine(ink, center, Offset(w / 2, h * 0.2f), line.width, StrokeCap.Round)
        }
        Mark.GONE -> drawLine(ink, Offset(0f, h / 2), Offset(w, h / 2), line.width, StrokeCap.Round)
    }
}
