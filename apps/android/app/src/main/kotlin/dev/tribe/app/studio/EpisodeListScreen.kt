package dev.tribe.app.studio

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.tribe.app.LocalGraph
import dev.tribe.app.LocalNav
import dev.tribe.app.PageState
import dev.tribe.app.held

/** All episodes of one drama. What is chosen is saved with the page, so it outlives a turn and a killed process. */
@Composable
internal fun EpisodeListScreen(drama: String) {
    val graph = LocalGraph.current
    val nav = LocalNav.current
    val desk = held { EpisodeDesk(drama, StudioCalls(graph.api) { graph.network.value }, graph.pages, it) }
    var chosen by rememberSaveable(stateSaver = IDS) { mutableStateOf(emptySet()) }
    var page by rememberSaveable { mutableIntStateOf(0) }
    val state by desk.state.collectAsStateWithLifecycle()
    val saving by desk.saving.collectAsStateWithLifecycle()
    val list = when (val now = state) {
        is PageState.Ready -> PageState.Ready(EpisodeList(now.data.episodes, chosen, page, saving), now.asOf, now.fault)
        PageState.Loading -> PageState.Loading
        PageState.Empty -> PageState.Empty
        is PageState.Failed -> now
        is PageState.Gone -> now
    }
    EpisodeListPage(list, drama) { tap ->
        when (tap) {
            is ListTap.Choose -> {
                chosen = if (tap.on) chosen + tap.ids else chosen - tap.ids
                desk.again()
            }
            is ListTap.Turn -> page = tap.page
            is ListTap.Season -> desk.season((list as PageState.Ready).data.picked, tap.season)
            is ListTap.Open -> nav.open(tap.screen)
        }
    }
}

private val IDS = listSaver<Set<String>, String>({ it.toList() }, { it.toSet() })
