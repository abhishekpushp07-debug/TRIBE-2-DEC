package dev.tribe.app.studio

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import dev.tribe.app.Action
import dev.tribe.app.PageState
import dev.tribe.app.R
import dev.tribe.app.ui.Button
import dev.tribe.app.ui.Galaxy
import dev.tribe.app.ui.Heading
import dev.tribe.app.ui.Notice
import dev.tribe.app.ui.Page
import dev.tribe.app.ui.Text
import dev.tribe.app.ui.text
import dev.tribe.contracts.CreateDramaBodyRating
import dev.tribe.contracts.DeclareDramaRightsBodyMusic
import dev.tribe.contracts.DeclareDramaRightsBodyPicture

/** First what the creator has to settle, then the questions that he answers once, then the episodes in their order. */
@Composable
internal fun BulkPickPage(state: PageState<BulkPick>, tap: (PickTap) -> Unit) =
    Page(R.string.studio_episodes_add_title, state) { pick ->
        val step = pick.step
        if (step is Step.Made) {
            Notice(R.string.studio_episodes_add_done, action = Action(R.string.studio_episodes_uploads) { tap(PickTap.Uploads) })
            return@Page
        }
        if (pick.files.isEmpty()) {
            Notice(R.string.studio_episodes_add_empty, action = Action(R.string.studio_episodes_add_choose) { tap(PickTap.Choose) })
            return@Page
        }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(Galaxy.space)) {
            item { Placed(pick, tap) }
            // Whose number he types stays here until he is done, also when the first digit already fits.
            items(pick.rows.filter { !it.left && (it.typed || it.mark != null) }, { "open " + it.file.uri }) {
                Open(it, pick.byHand.filled, tap)
            }
            if (!pick.drama.rated || !pick.drama.declared) item { Questions(pick, tap) }
            item { Send(pick, tap) }
            item { Heading(stringResource(R.string.studio_episodes_order)) }
            items(pick.rows.filter { it.mark == null }, { it.file.uri }) { Row(it, tap) }
        }
    }

/** How many have their number and how many need a look; spoken again when it changes. */
@Composable
private fun Placed(pick: BulkPick, tap: (PickTap) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(Galaxy.gap)) {
    val placed = stringResource(R.string.studio_episodes_add_placed, pick.ready.size, pick.files.size)
    val marked = pick.marked.size
    val open = if (marked == 0) "" else " " + pluralStringResource(R.plurals.studio_episodes_add_marked, marked, marked)
    Text(placed + open, Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite })
    Wrapped {
        Button(R.string.studio_episodes_add_more) { tap(PickTap.Choose) }
        if (marked > 0) {
            Button(R.string.studio_episodes_add_leave_all) { tap(PickTap.LeaveMarked) }
            Button(R.string.studio_episodes_add_next) { tap(PickTap.NextFree) }
        }
    }
}

@Composable
private fun Open(row: PickedRow, filled: Int, tap: (PickTap) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(Galaxy.gap)) {
    val why = when (row.mark) {
        Mark.MISSING -> stringResource(R.string.studio_episodes_add_missing)
        Mark.DOUBTFUL -> stringResource(R.string.studio_episodes_add_doubtful)
        Mark.DOUBLE -> stringResource(R.string.studio_episodes_add_double, row.number ?: 0)
        Mark.TAKEN -> stringResource(R.string.studio_episodes_add_taken, row.number ?: 0)
        null -> null
    }
    Text(row.file.name)
    TextBox(
        R.string.studio_episodes_add_number,
        row.number?.toString().orEmpty(),
        { tap(PickTap.Number(row.file.uri, it.toIntOrNull())) },
        start = filled,
        wrong = why,
        digits = true,
    )
    Button(R.string.studio_episodes_add_leave) { tap(PickTap.Leave(row.file.uri, true)) }
}

/** Asked once for the whole set, and only what the drama has no answer for yet. */
@Composable
private fun Questions(pick: BulkPick, tap: (PickTap) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(Galaxy.space)) {
    val form = pick.form
    val answer: (SetForm) -> Unit = { tap(PickTap.Answer(it)) }
    Heading(stringResource(R.string.studio_episodes_once))
    if (!pick.drama.rated) PickOne(R.string.studio_episodes_rating, RATINGS, form.rating) { answer(form.copy(rating = it)) }
    if (pick.drama.declared) return@Column
    PickOne(R.string.studio_episodes_picture, OWNERS, form.picture) { answer(form.copy(picture = it)) }
    PickOne(R.string.studio_episodes_story, OWNERS, form.story) { answer(form.copy(story = it)) }
    PickOne(R.string.studio_episodes_music, MUSIC, form.music) { answer(form.copy(music = it)) }
    if (form.licensed) TextBox(R.string.studio_episodes_proof, form.proof, { answer(form.copy(proof = it)) })
}

/** The one yes, or what stands before it. */
@Composable
private fun Send(pick: BulkPick, tap: (PickTap) -> Unit) {
    val step = pick.step
    when {
        step == Step.Sending -> Note(stringResource(R.string.studio_episodes_sending))
        pick.marked.isNotEmpty() -> Note(stringResource(R.string.studio_episodes_settle))
        !pick.answered -> Note(stringResource(R.string.studio_episodes_answer))
        pick.ready.isNotEmpty() -> Column(verticalArrangement = Arrangement.spacedBy(Galaxy.gap)) {
            if (step is Step.Failed) Note(stringResource(step.fault.text()), Galaxy.warm)
            Text(pluralStringResource(R.plurals.studio_episodes_make, pick.ready.size, pick.ready.size))
            Button(R.string.studio_episodes_send, strong = true) { tap(PickTap.Send) }
        }
    }
}

@Composable
private fun Row(row: PickedRow, tap: (PickTap) -> Unit) = Column(Modifier.fillMaxWidth().padding(bottom = Galaxy.gap)) {
    val title = row.file.read.title.ifEmpty { row.file.name }
    Text(if (row.left) title else stringResource(R.string.studio_episodes_row, row.number ?: 0, title), color = if (row.left) Galaxy.muted else Galaxy.star)
    if (row.left) Button(R.string.studio_episodes_add_back) { tap(PickTap.Leave(row.file.uri, false)) }
}

/** Buttons beside each other as long as their words fit. */
@Composable
internal fun Wrapped(content: @Composable () -> Unit) =
    FlowRow(horizontalArrangement = Arrangement.spacedBy(Galaxy.gap), verticalArrangement = Arrangement.spacedBy(Galaxy.gap)) {
        content()
    }

private val RATINGS = listOf(
    CreateDramaBodyRating.U to R.string.studio_episodes_rating_u,
    CreateDramaBodyRating.UA7 to R.string.studio_episodes_rating_ua7,
    CreateDramaBodyRating.UA13 to R.string.studio_episodes_rating_ua13,
    CreateDramaBodyRating.UA16 to R.string.studio_episodes_rating_ua16,
)

private val OWNERS = listOf(
    DeclareDramaRightsBodyPicture.OWN to R.string.studio_episodes_own,
    DeclareDramaRightsBodyPicture.LICENSED to R.string.studio_episodes_licensed,
    DeclareDramaRightsBodyPicture.UNSURE to R.string.studio_episodes_unsure,
)

private val MUSIC = listOf(
    DeclareDramaRightsBodyMusic.OWN to R.string.studio_episodes_own,
    DeclareDramaRightsBodyMusic.LICENSED to R.string.studio_episodes_licensed,
    DeclareDramaRightsBodyMusic.LIBRARY to R.string.studio_episodes_library,
    DeclareDramaRightsBodyMusic.NONE to R.string.studio_episodes_silent,
    DeclareDramaRightsBodyMusic.UNSURE to R.string.studio_episodes_unsure,
)
