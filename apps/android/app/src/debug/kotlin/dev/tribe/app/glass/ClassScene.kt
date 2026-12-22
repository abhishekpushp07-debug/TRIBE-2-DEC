package dev.tribe.app.glass

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import dev.tribe.app.R

/** A caller can swap the sky while the local exercise stays on the same step. */
@Composable
internal fun ClassScene(direction: Direction, changeDirection: () -> Unit) {
    val view = LocalView.current
    var lesson by remember { mutableStateOf(Lesson()) }
    var confirmation by remember { mutableStateOf<Lesson?>(null) }
    val before = lesson
    val update: (Lesson) -> Unit = {
        // An earlier button can still be dispatched before the next frame.
        if (lesson === before) {
            if (it.completed > lesson.completed) view.signal(Feedback.STEP_COMPLETE)
            confirmation = it.takeIf { next -> next.completed > lesson.completed }
            lesson = it
        }
    }
    Column(
        Modifier.fillMaxSize().galaxy(direction).windowInsetsPadding(WindowInsets.safeDrawing),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        ClassBody(Modifier.fillMaxWidth().weight(1f), direction, changeDirection, lesson, confirmation != null, update)
        confirmation?.let { step ->
            GlassToast(
                direction,
                step,
                undo = { if (confirmation === step) update(step.undo()) },
                dismiss = { if (confirmation === step) confirmation = null },
            )
        }
    }
}

@Composable
private fun ClassBody(
    modifier: Modifier,
    direction: Direction,
    changeDirection: () -> Unit,
    lesson: Lesson,
    confirming: Boolean,
    update: (Lesson) -> Unit,
) {
    BoxWithConstraints(modifier) {
        val margin = if (maxWidth < 400.dp) 16.dp else 24.dp
        val coverHeight = if (maxHeight < 700.dp) 190.dp else 272.dp
        Column(
            modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
                .heightIn(min = maxHeight).padding(horizontal = margin, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            val description = stringResource(R.string.lesson_change, direction.label)
            Box(
                modifier = Modifier.sizeIn(minWidth = 48.dp, minHeight = 48.dp)
                    .clip(CircleShape).background(Glass.Scrim)
                    .border(1.dp, direction.rim, CircleShape)
                    .clickable(role = Role.Button, onClick = changeDirection)
                    .clearAndSetSemantics { contentDescription = description }
                    .padding(horizontal = 20.dp, vertical = 10.dp),
                contentAlignment = Alignment.Center,
            ) {
                BasicText(
                    stringResource(R.string.lesson_demo, direction.label),
                    style = Glass.Label.copy(textAlign = TextAlign.Center),
                )
            }
            Spacer(Modifier.weight(1f))
            Box(Modifier.fillMaxWidth().height(coverHeight).recordCover(direction))
            LessonPanel(direction, lesson, confirming, update)
            Spacer(Modifier.weight(1f))
        }
    }
}

@Composable
private fun LessonPanel(direction: Direction, lesson: Lesson, confirming: Boolean, update: (Lesson) -> Unit) {
    val shape = RoundedCornerShape(24.dp)
    Column(
        modifier = Modifier.widthIn(max = 440.dp).fillMaxWidth().clip(shape)
            .background(Glass.Scrim).background(direction.fill).border(1.dp, direction.rim, shape)
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        BasicText(
            stringResource(R.string.lesson_title),
            modifier = Modifier.semantics { heading() },
            style = direction.display,
        )
        BasicText(
            stringResource(R.string.lesson_progress, lesson.completed, lesson.total),
            modifier = if (confirming) Modifier else Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            style = Glass.Label,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            repeat(lesson.total) { step ->
                val segment = Modifier.weight(1f).height(6.dp)
                Spacer(
                    if (step < lesson.completed) {
                        segment.background(direction.action, CircleShape)
                    } else {
                        segment.border(1.dp, Glass.Muted, CircleShape)
                    },
                )
            }
        }
        if (lesson.practicing) {
            val cue = when (lesson.completed) {
                2 -> R.string.lesson_pulse
                3 -> R.string.lesson_pause
                else -> R.string.lesson_rhythm
            }
            BasicText(stringResource(cue), Modifier.semantics { liveRegion = LiveRegionMode.Polite }, Glass.Body)
        }
        if (lesson.done) BasicText(stringResource(R.string.lesson_done), style = Glass.Body)
        Controls(direction, lesson, confirming, update)
    }
}

@Composable
private fun Controls(direction: Direction, lesson: Lesson, confirming: Boolean, update: (Lesson) -> Unit) {
    val label = when {
        lesson.done -> R.string.lesson_reset
        lesson.practicing -> R.string.lesson_finish
        else -> R.string.lesson_open
    }
    Row(
        modifier = Modifier.fillMaxWidth().clip(CircleShape).background(direction.action)
            .clickable(role = Role.Button) {
                update(when {
                    lesson.done -> lesson.reset()
                    lesson.practicing -> lesson.finish()
                    else -> lesson.start()
                })
            }.padding(6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (!lesson.practicing && !lesson.done) PlayMark()
        BasicText(
            stringResource(label),
            Modifier.weight(1f).padding(horizontal = 12.dp, vertical = 12.dp),
            style = Glass.Body.copy(color = Glass.Deep, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center),
        )
    }
    if (lesson.practicing || (!confirming && lesson.completed > 2)) {
        val secondary = if (lesson.practicing) R.string.lesson_close else R.string.lesson_undo
        Box(
            modifier = Modifier.fillMaxWidth().sizeIn(minWidth = 48.dp, minHeight = 48.dp)
                .clip(CircleShape).clickable(role = Role.Button) {
                    update(if (lesson.practicing) lesson.close() else lesson.undo())
                },
            contentAlignment = Alignment.Center,
        ) { BasicText(stringResource(secondary), style = Glass.Body.copy(textAlign = TextAlign.Center)) }
    }
}

@Composable
private fun PlayMark() {
    Canvas(Modifier.size(48.dp).background(Glass.Deep, CircleShape)) {
        val triangle = Path().apply {
            moveTo(size.width * 0.40f, size.height * 0.30f)
            lineTo(size.width * 0.72f, size.height * 0.50f)
            lineTo(size.width * 0.40f, size.height * 0.70f)
            close()
        }
        drawPath(triangle, Glass.Star)
    }
}
