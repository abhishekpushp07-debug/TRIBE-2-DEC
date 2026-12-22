package dev.tribe.app.studio

import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.maxLengthReject
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.then
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import dev.tribe.app.ui.Galaxy
import dev.tribe.app.ui.Text
import dev.tribe.app.ui.focusRing
import kotlinx.coroutines.flow.filter

/** A sentence on glass inside a list; [Notice][dev.tribe.app.ui.Notice] is the one that stands alone on a page. */
@Composable
internal fun Note(text: String, colour: Color = Galaxy.star) = Text(
    text,
    Modifier
        .fillMaxWidth()
        .background(Galaxy.scrim, Galaxy.card)
        .border(Galaxy.hairline, Galaxy.rim, Galaxy.card)
        .padding(Galaxy.space),
    color = colour,
)

/** A line that is ticked or not. All of it is the target, and all of it is read as one. */
@Composable
internal fun Ticked(
    on: Boolean,
    change: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    inside: @Composable ColumnScope.() -> Unit,
) = Line(modifier.focusRing(12.dp).toggleable(on, role = Role.Checkbox, onValueChange = change), { box(on) }, inside)

/** A short word that is on or off, in a row with others of its kind. */
@Composable
internal fun Chip(text: String, on: Boolean, act: () -> Unit) = Box(
    Modifier
        .focusRing()
        .sizeIn(minWidth = Galaxy.touch, minHeight = Galaxy.touch)
        .clip(Galaxy.pill)
        .background(if (on) Galaxy.nebula else Galaxy.scrim)
        .border(if (on) 2.dp else Galaxy.hairline, if (on) Galaxy.action else Galaxy.line, Galaxy.pill)
        .selectable(on, role = Role.Button, onClick = act)
        .padding(horizontal = Galaxy.space, vertical = Galaxy.gap),
    Alignment.Center,
) { Text(text) }

/** One of a few: a question and its answers. */
@Composable
internal fun <T> PickOne(@StringRes question: Int, answers: List<Pair<T, Int>>, chosen: T?, choose: (T) -> Unit) =
    Column(Modifier.selectableGroup()) {
        Text(question, color = Galaxy.muted)
        for ((answer, label) in answers) {
            val on = answer == chosen
            val target = Modifier.focusRing(12.dp).selectable(on, role = Role.RadioButton) { choose(answer) }
            Line(target, { ring(on) }) { Text(label) }
        }
    }

@Composable
private fun Line(modifier: Modifier, sign: DrawScope.() -> Unit, inside: @Composable ColumnScope.() -> Unit) = Row(
    modifier.fillMaxWidth().heightIn(min = Galaxy.touch).padding(vertical = Galaxy.gap),
    Arrangement.spacedBy(Galaxy.space),
    Alignment.CenterVertically,
) {
    Box(Modifier.padding(start = 4.dp).size(24.dp).drawBehind(sign))
    Column(Modifier.weight(1f), content = inside)
}

/**
 * A place to type. It begins with [text], tells every [change], and is made anew when [start] is another one, for a text
 * that comes from elsewhere. [wrong] says in words what is not right with it.
 */
@Composable
internal fun TextBox(
    @StringRes label: Int,
    text: String,
    change: (String) -> Unit,
    modifier: Modifier = Modifier,
    start: Any? = null,
    wrong: String? = null,
    digits: Boolean = false,
) = key(start) {
    val field = rememberTextFieldState(text)
    val tell by rememberUpdatedState(change)
    LaunchedEffect(field) {
        var told = text
        snapshotFlow { field.text.toString() }.filter { it != told }.collect {
            told = it
            tell(it)
        }
    }
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(4.dp)) {
        val name = stringResource(label)
        Text(name, style = Galaxy.label, color = Galaxy.muted)
        BasicTextField(
            field,
            modifier.fillMaxWidth().semantics {
                contentDescription = name
                wrong?.let { error(it) }
            },
            inputTransformation = if (digits) DIGITS else null,
            textStyle = Galaxy.body.copy(color = Galaxy.star),
            keyboardOptions = if (digits) KeyboardOptions(keyboardType = KeyboardType.Number) else KeyboardOptions.Default,
            cursorBrush = SolidColor(Galaxy.action),
            decorator = { inner -> Frame(wrong == null, inner) },
        )
        wrong?.let { Text(it, style = Galaxy.label, color = Galaxy.warm) }
    }
}

@Composable
private fun Frame(right: Boolean, inner: @Composable () -> Unit) = Box(
    Modifier
        .heightIn(min = Galaxy.touch)
        .background(Galaxy.scrim, Galaxy.card)
        .border(Galaxy.hairline, if (right) Galaxy.line else Galaxy.warm, Galaxy.card)
        .padding(12.dp),
    Alignment.CenterStart,
) { inner() }

private val DIGITS = InputTransformation.maxLengthReject(3).then { if (!asCharSequence().all(Char::isDigit)) revertAllChanges() }

private fun DrawScope.box(on: Boolean) {
    val corner = CornerRadius(6.dp.toPx())
    val line = 2.dp.toPx()
    if (!on) return drawRoundRect(Galaxy.line, cornerRadius = corner, style = Stroke(line))
    drawRoundRect(Galaxy.action, cornerRadius = corner)
    val low = Offset(size.width * 0.42f, size.height * 0.7f)
    drawLine(Galaxy.void, Offset(size.width * 0.22f, size.height * 0.52f), low, line * 1.5f)
    drawLine(Galaxy.void, low, Offset(size.width * 0.78f, size.height * 0.3f), line * 1.5f)
}

private fun DrawScope.ring(on: Boolean) {
    drawCircle(if (on) Galaxy.action else Galaxy.line, size.minDimension / 2 - 1.dp.toPx(), style = Stroke(2.dp.toPx()))
    if (on) drawCircle(Galaxy.action, size.minDimension / 4)
}
