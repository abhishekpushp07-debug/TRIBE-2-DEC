package dev.tribe.app.studio

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.Screen
import dev.tribe.app.ui.Button
import dev.tribe.app.ui.Galaxy
import dev.tribe.app.ui.Page
import dev.tribe.app.ui.Text
import dev.tribe.app.ui.text
import dev.tribe.contracts.CreateDramaState
import dev.tribe.contracts.ListEpisodesEpisode

/** Every episode with its tick. The count and what can be done with the chosen ones stay in sight, under the thumb. */
@Composable
internal fun EpisodeListPage(state: PageState<EpisodeList>, drama: String = "", tap: (ListTap) -> Unit = {}) =
    Page(R.string.studio_myepisodes_title, state) { list ->
        LazyColumn(Modifier.weight(1f)) {
            item { Ways(drama, tap) }
            if (list.rows.isEmpty()) {
                item { Note(stringResource(R.string.studio_episodes_none)) }
                return@LazyColumn
            }
            item { Choosing(list, tap) }
            items(list.shown, { it.id }, { "episode" }) { Row(it, it.id in list.chosen, tap) }
        }
        if (list.rows.isNotEmpty()) Chosen(list, tap)
    }

/** From here to everything else that is done with the episodes of a drama. */
@Composable
private fun Ways(drama: String, tap: (ListTap) -> Unit) = Wrapped {
    Button(R.string.studio_episodes_way_add) { tap(ListTap.Open(Screen.StudioAdd(drama))) }
    Button(R.string.studio_episodes_way_plan) { tap(ListTap.Open(Screen.StudioPlan(drama))) }
}

/** Groups to choose at once, and the hundreds of a long drama. */
@Composable
private fun Choosing(list: EpisodeList, tap: (ListTap) -> Unit) =
    Column(Modifier.padding(top = Galaxy.space), Arrangement.spacedBy(Galaxy.gap)) {
        Text(R.string.studio_episodes_choose, color = Galaxy.muted)
        Wrapped {
            for (group in groups(list.rows)) {
                val on = list.chosen.containsAll(group.ids)
                Chip(group.name.text(), on) { tap(ListTap.Choose(group.ids, !on)) }
            }
        }
        if (list.pages.size < 2) return@Column
        Text(R.string.studio_episodes_pages, color = Galaxy.muted)
        Wrapped {
            list.pages.forEachIndexed { page, rows ->
                val name = stringResource(R.string.studio_episodes_page, rows.first().number, rows.last().number)
                Chip(name, page == list.page) { tap(ListTap.Turn(page)) }
            }
        }
    }

@Composable
private fun Group.Name.text(): String = when (this) {
    Group.Name.All -> stringResource(R.string.studio_episodes_all)
    Group.Name.Drafts -> stringResource(R.string.studio_episodes_drafts)
    is Group.Name.Season -> stringResource(R.string.studio_episodes_season, number)
}

/** "12 of 100 selected": the one place of this page that speaks when it changes. */
@Composable
private fun Chosen(list: EpisodeList, tap: (ListTap) -> Unit) = Column(
    Modifier.fillMaxWidth().padding(bottom = Galaxy.space),
    Arrangement.spacedBy(Galaxy.gap),
) {
    val count = stringResource(R.string.studio_episodes_chosen, list.picked.size, list.rows.size)
    // As wide as the page: a place that grew with its text would be read twice.
    Text(count + saved(list.saving), Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite })
    val one = list.picked.singleOrNull()
    if (one != null) Button(R.string.studio_episodes_captions) { tap(ListTap.Open(Screen.StudioCaptions(one.id))) }
    if (list.picked.isNotEmpty() && list.saving != Saving.Going) Season(list, tap)
}

@Composable
private fun saved(saving: Saving): String = when (saving) {
    Saving.None -> ""
    Saving.Going -> " " + stringResource(R.string.studio_episodes_saving)
    is Saving.Done -> " " + pluralStringResource(R.plurals.studio_episodes_saved, saving.changed, saving.changed)
    is Saving.Failed -> " " + stringResource(saving.fault.text()) + " " +
        stringResource(R.string.studio_episodes_unsaved, saving.numbers.min(), saving.numbers.max())
}

/** One save gives all chosen episodes the same season. */
@Composable
private fun ColumnScope.Season(list: EpisodeList, tap: (ListTap) -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    var season by rememberSaveable { mutableStateOf("") }
    if (!open) return Button(R.string.studio_episodes_change_season) { open = true }
    TextBox(R.string.studio_episodes_season_number, season, { season = it }, digits = true)
    Wrapped {
        Button(R.string.studio_episodes_season_save, strong = true) {
            val number = season.toIntOrNull()?.takeIf { it > 0 } ?: return@Button
            open = false
            tap(ListTap.Season(number))
        }
        Button(R.string.studio_episodes_season_leave) { open = false }
    }
}

@Composable
private fun Row(episode: ListEpisodesEpisode, on: Boolean, tap: (ListTap) -> Unit) =
    Ticked(on, { tap(ListTap.Choose(setOf(episode.id), it)) }) {
        val title = episode.title.ifEmpty { stringResource(R.string.studio_episodes_untitled) }
        Text(stringResource(R.string.studio_episodes_row, episode.number, title))
        Text(episode.stands(), style = Galaxy.label, color = Galaxy.muted)
    }

/** One word for where an episode stands. */
@StringRes
private fun ListEpisodesEpisode.stands(): Int = when {
    held -> R.string.studio_episodes_held
    state == CreateDramaState.PUBLISHED -> R.string.studio_episodes_out
    state == CreateDramaState.HIDDEN -> R.string.studio_episodes_hidden
    state == CreateDramaState.REMOVED -> R.string.studio_episodes_removed
    !videoReady -> R.string.studio_episodes_no_video
    state == CreateDramaState.SCHEDULED -> R.string.studio_episodes_planned
    else -> R.string.studio_episodes_draft
}
