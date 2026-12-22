package dev.tribe.app.glass

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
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
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import dev.tribe.app.R
import dev.tribe.app.shell.ScreenState

@Composable
internal fun DesignGuide(direction: Direction, back: () -> Unit) {
    Dialog(
        onDismissRequest = back,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        Box(
            Modifier.fillMaxSize().galaxy(direction).windowInsetsPadding(WindowInsets.safeDrawing),
            contentAlignment = Alignment.TopCenter,
        ) {
            Column(Modifier.widthIn(max = 480.dp).fillMaxWidth().padding(horizontal = 16.dp)) {
                Row(
                    Modifier.fillMaxWidth().padding(vertical = 8.dp)
                        .background(Glass.Scrim, RoundedCornerShape(24.dp)).padding(horizontal = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    BasicText(
                        stringResource(R.string.guide_title),
                        Modifier.weight(1f).padding(8.dp).semantics { heading() },
                        style = Glass.Body.copy(fontWeight = FontWeight.SemiBold),
                    )
                    GuideAction(stringResource(R.string.guide_back), direction, back)
                }
                Column(
                    Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    BasicText(
                        direction.label,
                        Modifier.background(Glass.Scrim, RoundedCornerShape(12.dp))
                            .padding(horizontal = 12.dp, vertical = 4.dp),
                        style = direction.display,
                    )
                    Palette(direction)
                    Specimen(direction)
                    TimelineSample(direction)
                    StateSample(direction)
                    UploadSample(direction)
                }
            }
        }
    }
}

@Composable
internal fun Panel(title: String, direction: Direction, content: @Composable () -> Unit) {
    val shape = RoundedCornerShape(24.dp)
    Column(
        Modifier.fillMaxWidth().background(Glass.Deep, shape).background(direction.fill, shape)
            .border(1.dp, direction.rim, shape).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        BasicText(
            title, Modifier.semantics { heading() },
            style = Glass.Body.copy(color = direction.action, fontWeight = FontWeight.SemiBold),
        )
        content()
    }
}

@Composable
private fun Palette(direction: Direction) {
    Panel(stringResource(R.string.guide_colours), direction) {
        Swatch(stringResource(R.string.guide_ink), Glass.Star)
        Swatch(stringResource(R.string.guide_surface), Glass.Deep)
        Swatch(stringResource(R.string.guide_action), direction.action)
    }
}

@Composable
private fun Swatch(name: String, colour: Color) {
    val value = "#" + colour.toArgb().toUInt().toString(16).takeLast(6).uppercase()
    Row(
        Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(22.dp).background(colour, CircleShape).border(1.dp, Glass.Muted, CircleShape))
        BasicText(name, Modifier.weight(1f), style = Glass.Body)
        BasicText(value, style = Glass.Label)
    }
}

@Composable
private fun Specimen(direction: Direction) {
    Panel(stringResource(R.string.guide_type), direction) {
        BasicText(stringResource(R.string.player_title), style = direction.display)
        BasicText(
            stringResource(
                R.string.guide_sizes,
                direction.display.fontSize.value.toInt(),
                Glass.Body.fontSize.value.toInt(),
            ),
            style = Glass.Body,
        )
    }
}

@Composable
private fun TimelineSample(direction: Direction) {
    var sample by remember { mutableStateOf(PlayerState()) }
    Panel(stringResource(R.string.guide_timeline), direction) {
        Timeline(direction, sample) { sample = it }
        Row(verticalAlignment = Alignment.CenterVertically) {
            BasicText(
                stringResource(R.string.player_elapsed, sample.seconds, PlayerState.DURATION),
                Modifier.weight(1f).clearAndSetSemantics {},
                style = Glass.Label,
            )
            GuideAction(stringResource(R.string.guide_reset), direction) { sample = PlayerState() }
        }
    }
}

@Composable
internal fun GuideAction(label: String, direction: Direction, action: () -> Unit) {
    Box(
        Modifier.sizeIn(minWidth = 48.dp, minHeight = 48.dp).clip(CircleShape)
            .clickable(role = Role.Button, onClick = action).padding(horizontal = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        BasicText(label, style = Glass.Body.copy(color = direction.action))
    }
}

@Composable
private fun StateSample(direction: Direction) {
    var step by remember { mutableIntStateOf(0) }
    val state = when (step) {
        0 -> ScreenState.Loading
        1 -> ScreenState.Empty
        2 -> ScreenState.Ready(stringResource(R.string.player_title))
        3 -> ScreenState.AccessChanged
        else -> ScreenState.Failed { step = 2 }
    }
    Panel(stringResource(R.string.guide_states, step + 1), direction) {
        Row(
            Modifier.fillMaxWidth().padding(vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            repeat(5) { index ->
                val active = index == step
                Box(
                    Modifier.weight(1f).height(if (active) 6.dp else 2.dp)
                        .background(if (active) direction.action else Glass.Muted, CircleShape),
                )
            }
        }
        GlassState(direction, state)
        GuideAction(stringResource(R.string.guide_next_state), direction) { step = (step + 1) % 5 }
    }
}

@Composable
internal fun GlassState(direction: Direction, state: ScreenState<String>) {
    Column(
        Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        when (state) {
            ScreenState.Loading -> {
                BasicText(stringResource(R.string.loading), style = Glass.Body)
                Skeleton(direction)
            }
            ScreenState.Empty -> {
                BasicText(stringResource(R.string.empty), style = Glass.Body)
                BasicText(stringResource(R.string.empty_detail), style = Glass.Label)
            }
            is ScreenState.Ready -> {
                BasicText(stringResource(R.string.ready), style = Glass.Label)
                BasicText(state.data, style = Glass.Body.copy(fontWeight = FontWeight.SemiBold))
            }
            ScreenState.AccessChanged -> BasicText(stringResource(R.string.access_changed), style = Glass.Body)
            is ScreenState.Failed -> {
                BasicText(stringResource(state.text), style = Glass.Body)
                state.retry?.let { GuideAction(stringResource(R.string.retry), direction, it) }
            }
        }
    }
}

// Static devices retain the highlight without scheduling animation frames.
@Composable
private fun Skeleton(direction: Direction) {
    val tint = direction.action.copy(alpha = 0.14f)
    val band = Brush.horizontalGradient(listOf(tint, Glass.Highlight, tint))
    Row(
        Modifier.fillMaxWidth().padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(40.dp).background(band, CircleShape))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.fillMaxWidth(0.88f).height(10.dp).background(band, CircleShape))
            Box(Modifier.fillMaxWidth(0.55f).height(8.dp).background(band, CircleShape))
        }
    }
}
