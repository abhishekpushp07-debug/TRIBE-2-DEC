package dev.tribe.app.glass

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import dev.tribe.app.R

@Composable
internal fun PlayerScene(
    direction: Direction,
    initial: PlayerState,
    changeDirection: () -> Unit,
    minimize: (PlayerState) -> Unit,
) {
    var state by remember { mutableStateOf(initial) }
    var speeds by remember { mutableStateOf(false) }
    BoxWithConstraints(
        Modifier.fillMaxSize().galaxy(direction).windowInsetsPadding(WindowInsets.safeDrawing),
    ) {
        val margin = if (maxWidth < 400.dp) 16.dp else 24.dp
        val frameHeight = minOf(maxWidth * 0.7f, maxHeight * 0.37f)
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
                .heightIn(min = maxHeight).padding(vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            FlowRow(
                Modifier.fillMaxWidth().padding(horizontal = margin),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                DesignButton(direction, changeDirection)
                Box(
                    Modifier.heightIn(min = 48.dp).clip(CircleShape).background(Glass.Deep)
                        .border(1.dp, direction.action, CircleShape)
                        .clickable(role = Role.Button) { minimize(state) }
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    BasicText(stringResource(R.string.mini_minimize), style = Glass.Body.copy(color = direction.action))
                }
            }
            Spacer(Modifier.weight(1f))
            Box(Modifier.padding(top = 16.dp).fillMaxWidth().height(frameHeight).episodeCover(direction))
            val shape = RoundedCornerShape(24.dp)
            Column(
                Modifier.padding(horizontal = margin, vertical = 12.dp).widthIn(max = 480.dp)
                    .fillMaxWidth().shadow(8.dp, shape).background(Glass.Deep)
                    .border(1.dp, direction.rim, shape).padding(16.dp),
            ) {
                BasicText(stringResource(R.string.player_paused), style = Glass.Label)
                BasicText(
                    stringResource(R.string.player_title),
                    Modifier.semantics { heading() },
                    style = direction.display,
                )
                Timeline(direction, state) { state = it }
                BasicText(
                    stringResource(R.string.player_elapsed, state.seconds, PlayerState.DURATION),
                    Modifier.clearAndSetSemantics {},
                    style = Glass.Label,
                )
                Spacer(Modifier.height(12.dp))
                Box(
                    Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(CircleShape)
                        .background(direction.action)
                        .clickable(role = Role.Button) { speeds = true }.padding(10.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    BasicText(
                        stringResource(R.string.player_speed, state.speed.factor),
                        style = Glass.Body.copy(color = Glass.Deep, textAlign = TextAlign.Center),
                    )
                }
            }
            Spacer(Modifier.weight(1f))
        }
    }
    if (speeds) {
        SpeedSheet(direction, state.speed, dismiss = { speeds = false }) {
            state = state.copy(speed = it)
            speeds = false
        }
    }
}

@Composable
private fun SpeedSheet(direction: Direction, current: Speed, dismiss: () -> Unit, select: (Speed) -> Unit) {
    Dialog(onDismissRequest = dismiss) {
        val view = LocalView.current
        val shape = RoundedCornerShape(24.dp)
        Column(
            Modifier.fillMaxWidth().clip(shape).background(Glass.Deep)
                .border(1.dp, direction.rim, shape).verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            BasicText(
                stringResource(R.string.player_choose),
                Modifier.semantics { heading() },
                style = direction.display,
            )
            Column(Modifier.selectableGroup()) {
                Speed.entries.forEach { speed ->
                    val active = speed == current
                    BasicText(
                        speed.factor,
                        Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(CircleShape)
                            .background(if (active) direction.action else Glass.Deep)
                            .selectable(selected = active, role = Role.RadioButton) {
                                if (!active) view.signal(Feedback.SELECTION)
                                select(speed)
                            }
                            .padding(12.dp),
                        style = Glass.Body.copy(color = if (active) Glass.Deep else Glass.Star, textAlign = TextAlign.Center),
                    )
                }
            }
            BasicText(
                stringResource(R.string.comparison_close),
                Modifier.fillMaxWidth().heightIn(min = 48.dp)
                    .clickable(role = Role.Button, onClick = dismiss).padding(12.dp),
                style = Glass.Body.copy(color = direction.action, textAlign = TextAlign.Center),
            )
        }
    }
}
