package dev.tribe.app.player

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.tribe.app.Action
import dev.tribe.app.LocalNav
import dev.tribe.app.Open
import dev.tribe.app.R
import dev.tribe.app.play.Phase
import dev.tribe.app.play.PlayState
import dev.tribe.app.play.PlayerOwner
import dev.tribe.app.ui.Button
import dev.tribe.app.ui.Galaxy
import dev.tribe.app.ui.Gone
import dev.tribe.app.ui.Notice
import dev.tribe.app.ui.Text
import dev.tribe.app.ui.text
import kotlinx.coroutines.delay

private const val CONTROLS_MS = 3_000L

/**
 * The player: a stage, the controls and the named places of [slots]. It holds no player of its own and asks nobody for a
 * video; [owner] does. [sheet] is what an open sheet asks of this page. Thin: play and pause with one tap, no timeline yet.
 */
@Composable
internal fun PlayerPage(owner: PlayerOwner, slots: PlayerSlots, sheet: SheetRoom = SheetRoom()) {
    val state by owner.state.collectAsStateWithLifecycle()
    val target = state.target ?: return
    val name = stringResource(R.string.player_page_title)
    val below = with(LocalDensity.current) { sheet.height.toDp() }
    val hidden = if (sheet.hidesPlayer) Modifier.clearAndSetSemantics {} else Modifier
    Box(
        Modifier.fillMaxSize().background(Galaxy.void).padding(bottom = below).semantics { paneTitle = name }.then(hidden),
    ) {
        val item = state.item
        when {
            state.phase == Phase.FAILED -> Middle {
                val fault = checkNotNull(state.fault) { "a failed player says why" }
                Notice(fault.text(), action = Action(R.string.ui_retry, owner::retry))
            }
            item == null -> Middle { Notice(R.string.player_page_finding) }
            state.phase == Phase.SHUT -> Shut(owner, state, slots)
            else -> Running(owner, state, slots, target.line)
        }
    }
}

/** The video with everything over it. */
@Composable
private fun Running(owner: PlayerOwner, state: PlayState, slots: PlayerSlots, video: String) {
    val room = PlayerRoom(owner, state, checkNotNull(state.item))
    var controls by remember(video) { mutableStateOf(true) }
    val runs = state.phase == Phase.PLAYING
    LaunchedEffect(controls, runs) {
        if (controls && runs) {
            delay(CONTROLS_MS)
            controls = false
        }
    }
    Stage(owner, state, Modifier.fillMaxSize())
    Box(
        Modifier.fillMaxSize().clickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
            onClickLabel = stringResource(R.string.player_page_controls),
        ) { controls = !controls },
    )
    if (controls) {
        val word = if (runs) R.string.player_page_pause else R.string.player_page_play
        Box(Modifier.fillMaxSize().safeDrawingPadding(), Alignment.Center) {
            Button(word, strong = true) { if (runs) owner.pause() else owner.play() }
        }
    }
    Box(Modifier.fillMaxSize().safeDrawingPadding().padding(Galaxy.gap)) {
        Column(Modifier.align(Alignment.CenterEnd), Arrangement.spacedBy(Galaxy.gap), Alignment.End) {
            slots.rail.forEach { it(room) }
        }
        Column(Modifier.align(Alignment.BottomStart).fillMaxWidth(), Arrangement.spacedBy(Galaxy.gap)) {
            if (state.phase == Phase.WAITING) Text(R.string.player_page_waiting, style = Galaxy.label)
            slots.line.forEach { it(room) }
            Text(stringResource(R.string.player_page_episode, room.item.number, room.item.face.title), style = Galaxy.label)
        }
    }
    if (state.phase == Phase.ENDED) Middle { slots.end.forEach { it(room) } }
}

/** No video here for this viewer now. The folder that knows the reason draws it; without one there is a calm card. */
@Composable
private fun Shut(owner: PlayerOwner, state: PlayState, slots: PlayerSlots) = Middle {
    val item = checkNotNull(state.item)
    val open = item.open
    when {
        open is Open.Gone -> Gone(open.reason)
        slots.shut.isEmpty() -> Notice(R.string.player_page_shut, action = Action(R.string.player_page_back, LocalNav.current::back))
        else -> slots.shut.forEach { it(PlayerRoom(owner, state, item)) }
    }
}

@Composable
private fun Middle(content: @Composable () -> Unit) =
    Row(Modifier.fillMaxSize().safeDrawingPadding(), Arrangement.Center, Alignment.CenterVertically) {
        Column(
            Modifier.widthIn(max = Galaxy.readable).verticalScroll(rememberScrollState()).padding(Galaxy.space),
            Arrangement.spacedBy(Galaxy.space),
        ) { content() }
    }
