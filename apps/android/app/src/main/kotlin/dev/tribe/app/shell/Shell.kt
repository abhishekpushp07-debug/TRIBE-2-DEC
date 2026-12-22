package dev.tribe.app.shell

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.SaveableStateHolder
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.tribe.app.Graph
import dev.tribe.app.LocalGraph
import dev.tribe.app.LocalHolder
import dev.tribe.app.LocalNav
import dev.tribe.app.player.PlayerPage
import dev.tribe.app.player.SheetRoom
import dev.tribe.app.ui.MessageLine
import dev.tribe.app.ui.Sheet
import dev.tribe.app.ui.nightSky

/** The whole app in one activity. [arrive] is told the model once, for whatever came in from outside before it. */
@Composable
internal fun TribeApp(graph: Graph, arrive: (ShellModel) -> Unit = {}) {
    val language by graph.language.choice.collectAsStateWithLifecycle()
    val model = rememberSaveable(
        saver = listSaver<ShellModel, String>(save = { it.lines() }, restore = { ShellModel.of(it, graph.player) }),
    ) { ShellModel(graph.player) }
    LaunchedEffect(model) { arrive(model) }
    InLanguage(language) {
        CompositionLocalProvider(LocalGraph provides graph, LocalNav provides model) { Shell(model) }
    }
}

@Composable
internal fun Shell(model: ShellModel) {
    val play by model.player.state.collectAsStateWithLifecycle()
    val places = rememberSaveableStateHolder()
    var sheetHeight by remember { mutableIntStateOf(0) }
    val sheet = model.sheet
    Box(Modifier.fillMaxSize().nightSky()) {
        if (play.target == null) {
            Column(Modifier.safeDrawingPadding()) {
                Box(Modifier.weight(1f)) { TabPage(model, places) }
                TabBar(model.stacks.tab, model::choose)
            }
        } else {
            val room = sheet?.room?.invoke() ?: SheetRoom()
            PlayerPage(model.player, PLAYER_PARTS, if (sheet == null) room else room.copy(height = sheetHeight))
        }
        if (sheet != null) {
            Sheet(sheet.title, model::closeSheet, { sheetHeight = it }) { sheet.content(model::closeSheet) }
        }
        model.line?.let { line ->
            MessageLine(line.text, line.action, Modifier.align(Alignment.BottomCenter)) { model.said(line) }
        }
    }
    BackHandler(sheet != null || play.target != null || model.stacks.back() != null, model::back)
}

/** The top page of the tab on the screen, with its scroll place and what it has loaded. */
@Composable
private fun TabPage(model: ShellModel, places: SaveableStateHolder) {
    val stacks = model.stacks
    val known = remember(places) { mutableSetOf<String>() }
    LaunchedEffect(stacks) {
        (known - stacks.keys.toSet()).forEach(places::removeState)
        known.clear()
        known += stacks.keys
    }
    places.SaveableStateProvider(stacks.topKey) {
        CompositionLocalProvider(LocalHolder provides model.holder(stacks.topKey)) { ScreenPage(stacks.top) }
    }
}
