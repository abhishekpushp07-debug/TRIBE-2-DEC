package dev.tribe.app.studio

import dev.tribe.app.Fault
import dev.tribe.app.PageState
import dev.tribe.app.Screen
import dev.tribe.app.net.Heard
import dev.tribe.app.net.PageLoad
import dev.tribe.app.net.Pages
import dev.tribe.contracts.Api
import dev.tribe.contracts.CreateDramaState
import dev.tribe.contracts.ListEpisodesAnswer
import dev.tribe.contracts.ListEpisodesEpisode
import dev.tribe.contracts.RenameEpisodesBody
import dev.tribe.contracts.RenameEpisodesBodyEpisode
import dev.tribe.contracts.RetryKey
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** How a change of many episodes stands. */
internal sealed interface Saving {
    data object None : Saving

    data object Going : Saving

    data class Done(val changed: Int) : Saving

    /** The sets with these [numbers] were not changed, every other one was. */
    data class Failed(val fault: Fault, val numbers: List<Int>) : Saving
}

/** One hundred episodes at a time, [chosen] over all of them. */
internal data class EpisodeList(
    val rows: List<ListEpisodesEpisode>,
    val chosen: Set<String> = emptySet(),
    val page: Int = 0,
    val saving: Saving = Saving.None,
) {
    val pages: List<List<ListEpisodesEpisode>> = rows.chunked(SET)
    val shown: List<ListEpisodesEpisode> = pages.getOrElse(page) { pages.lastOrNull().orEmpty() }
    val picked: List<ListEpisodesEpisode> = rows.filter { it.id in chosen }
}

internal sealed interface ListTap {
    data class Choose(val ids: Set<String>, val on: Boolean) : ListTap

    data class Turn(val page: Int) : ListTap

    data class Season(val season: Int) : ListTap

    data class Open(val screen: Screen) : ListTap
}

/** What can be chosen with one tap: all, the drafts, and each season when there is more than one. */
internal class Group(val name: Name, val ids: Set<String>) {
    sealed interface Name {
        data object All : Name

        data object Drafts : Name

        data class Season(val number: Long) : Name
    }
}

internal fun groups(rows: List<ListEpisodesEpisode>): List<Group> {
    val seasons = rows.groupBy { it.season }.takeIf { it.size > 1 }.orEmpty().toSortedMap()
    val drafts = rows.filter { it.state == CreateDramaState.DRAFT }
    return buildList {
        add(Group(Group.Name.All, rows.ids()))
        if (drafts.size in 1 until rows.size) add(Group(Group.Name.Drafts, drafts.ids()))
        seasons.forEach { (season, inside) -> add(Group(Group.Name.Season(season), inside.ids())) }
    }
}

private fun List<ListEpisodesEpisode>.ids() = map { it.id }.toSet()

/** The episodes of one drama, and one save for many of them. */
internal class EpisodeDesk(
    private val drama: String,
    private val calls: StudioCalls,
    pages: Pages,
    private val scope: CoroutineScope,
) {
    private val load = PageLoad(scope, { pages.askOwn { Api(it).listEpisodes(drama) } })
    private val going = MutableStateFlow<Saving>(Saving.None)
    val state: StateFlow<PageState<ListEpisodesAnswer>> = load.state
    val saving: StateFlow<Saving> = going.asStateFlow()

    /** The keys of the last wish. The same wish again keeps them, so a lost answer changes nothing twice. */
    private var wish: List<Pair<RenameEpisodesBody, RetryKey>> = emptyList()

    /** All of a hundred or none of them; more than a hundred go one set after the other. */
    fun season(episodes: List<ListEpisodesEpisode>, season: Int) {
        if (going.value == Saving.Going) return
        going.value = Saving.Going
        val sets = episodes.chunked(SET)
        val bodies = sets.map { set ->
            RenameEpisodesBody(set.map { RenameEpisodesBodyEpisode(it.id, season = season.toLong()) })
        }
        if (wish.map { it.first } != bodies) wish = bodies.map { it to RetryKey.fresh() }
        scope.launch {
            val answers = wish.map { (body, key) -> calls.ask { renameEpisodes(drama, key, body) } }
            val failed = sets.zip(answers).filter { (_, answer) -> answer is Heard.No }
            val fault = answers.firstNotNullOfOrNull { (it as? Heard.No)?.fault }
            going.value = if (fault == null) Saving.Done(episodes.size) else {
                Saving.Failed(fault, failed.flatMap { (set, _) -> set.map { it.number.toInt() } })
            }
            load.load()
        }
    }

    fun again() {
        going.value = Saving.None
    }
}

/** The server takes this many episodes in one save. */
private const val SET = 100
