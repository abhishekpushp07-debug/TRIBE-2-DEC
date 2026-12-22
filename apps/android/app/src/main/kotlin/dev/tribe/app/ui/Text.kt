package dev.tribe.app.ui

import androidx.annotation.StringRes
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign

/** Text that wraps and is never cut. */
@Composable
internal fun Text(
    text: String,
    modifier: Modifier = Modifier,
    style: TextStyle = Galaxy.body,
    color: Color = Galaxy.star,
    align: TextAlign = TextAlign.Unspecified,
) = BasicText(text, modifier, style.copy(color = color, textAlign = align))

@Composable
internal fun Text(
    @StringRes text: Int,
    modifier: Modifier = Modifier,
    style: TextStyle = Galaxy.body,
    color: Color = Galaxy.star,
    align: TextAlign = TextAlign.Unspecified,
) = Text(stringResource(text), modifier, style, color, align)

/** The name of a page or of a part of it; the screen reader jumps from one to the next. */
@Composable
internal fun Heading(text: String, modifier: Modifier = Modifier, style: TextStyle = Galaxy.heading) =
    Text(text, modifier.semantics { heading() }, style)
