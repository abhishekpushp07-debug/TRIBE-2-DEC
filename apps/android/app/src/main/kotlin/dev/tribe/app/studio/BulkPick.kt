package dev.tribe.app.studio

import dev.tribe.app.Fault
import dev.tribe.app.net.Heard
import dev.tribe.app.net.Refusal
import dev.tribe.contracts.AddEpisodesBody
import dev.tribe.contracts.AddEpisodesBodyEpisode
import dev.tribe.contracts.CreateDramaBodyRating
import dev.tribe.contracts.DeclareDramaRightsBody
import dev.tribe.contracts.DeclareDramaRightsBodyMusic
import dev.tribe.contracts.DeclareDramaRightsBodyPicture
import dev.tribe.contracts.EditDramaBody
import dev.tribe.contracts.RetryKey
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/** A video that the creator picked on this phone. */
internal data class Picked(val uri: String, val name: String, val bytes: Long?) {
    val read: FileName = readFileName(name)
}

/** What the creator has to settle before this file can go. */
internal enum class Mark { MISSING, DOUBTFUL, DOUBLE, TAKEN }

/** A picked file and the episode that it becomes. [typed]: he gave the number himself. [left]: he leaves the file out. */
internal data class PickedRow(
    val file: Picked,
    val number: Int?,
    val typed: Boolean = false,
    val left: Boolean = false,
    val mark: Mark? = null,
)

/**
 * What he settled himself, by the address of the file; his number counts more than the name. [filled]: how often the free
 * numbers were given out, which changes numbers that he did not type.
 */
internal data class ByHand(
    val numbers: Map<String, Int?> = emptyMap(),
    val left: Set<String> = emptySet(),
    val filled: Int = 0,
)

/** The questions that hold for the whole set. */
internal data class SetForm(
    val rating: CreateDramaBodyRating? = null,
    val picture: DeclareDramaRightsBodyPicture? = null,
    val story: DeclareDramaRightsBodyPicture? = null,
    val music: DeclareDramaRightsBodyMusic? = null,
    val proof: String = "",
) {
    val licensed = picture == LICENSED || story == LICENSED || music == DeclareDramaRightsBodyMusic.LICENSED
    val rights = picture != null && story != null && music != null && (!licensed || proof.trim().length >= 3)

    private companion object {
        val LICENSED = DeclareDramaRightsBodyPicture.LICENSED
    }
}

internal sealed interface Step {
    data object Picking : Step

    data object Sending : Step

    data class Failed(val fault: Fault) : Step

    data class Made(val drafts: Int) : Step
}

/** What the drama has already: its numbers with their season, and which of the two answers are still missing. */
internal data class Drama(val revision: Long, val taken: Map<Int, Int>, val rated: Boolean, val declared: Boolean)

/** The page of many files: nothing of it is sent before the creator says yes. */
internal data class BulkPick(
    val drama: Drama,
    val files: List<Picked> = emptyList(),
    val byHand: ByHand = ByHand(),
    val form: SetForm = SetForm(),
    val step: Step = Step.Picking,
) {
    val rows: List<PickedRow> = place(files, drama.taken, byHand)
    val marked = rows.filter { it.mark != null }
    val ready = rows.filter { it.mark == null && !it.left }
    val answered = (drama.rated || form.rating != null) && (drama.declared || form.rights)

    /** The lowest numbers that nothing has yet, one for each marked file. */
    val free: List<Int> = (1..MOST_EPISODES).minus(drama.taken.keys + ready.mapNotNull { it.number }).take(marked.size)
}

internal sealed interface PickTap {
    data object Choose : PickTap

    data class Number(val uri: String, val number: Int?) : PickTap

    data class Leave(val uri: String, val out: Boolean) : PickTap

    data object LeaveMarked : PickTap

    data object NextFree : PickTap

    data class Answer(val form: SetForm) : PickTap

    data object Send : PickTap

    data object Uploads : PickTap
}

/** A file and the draft that was made for it, for the queue of uploads. */
internal class DraftFile(val drama: String, val episode: String, val number: Int, val file: Picked)

/** Many videos at once become drafts in the order of their numbers. [send] hands them to the queue of uploads. */
internal class BulkPicker(
    private val drama: String,
    private val calls: StudioCalls,
    private val scope: CoroutineScope,
    private val send: suspend (List<DraftFile>) -> Unit,
) {
    private val desk = Desk(scope) { opened() }
    val state = desk.state

    /** One retry key for each hundred, as long as the wish is the same: an answer that got lost makes no second draft. */
    private var wish: List<Pair<AddEpisodesBody, RetryKey>> = emptyList()

    fun add(files: List<Picked>) =
        desk.change { it.copy(files = (it.files + files).distinctBy(Picked::uri), step = Step.Picking) }

    fun tap(tap: PickTap): Unit = when (tap) {
        is PickTap.Number -> byHand { it.copy(numbers = it.numbers + (tap.uri to tap.number)) }
        is PickTap.Leave -> byHand { it.copy(left = if (tap.out) it.left + tap.uri else it.left - tap.uri) }
        PickTap.LeaveMarked -> desk.change { pick ->
            pick.copy(byHand = pick.byHand.copy(left = pick.byHand.left + pick.marked.map { it.file.uri }))
        }
        PickTap.NextFree -> desk.change { pick ->
            val next = pick.marked.map { it.file.uri }.zip(pick.free)
            pick.copy(byHand = pick.byHand.copy(numbers = pick.byHand.numbers + next, filled = pick.byHand.filled + 1))
        }
        is PickTap.Answer -> desk.change { it.copy(form = tap.form) }
        PickTap.Send -> yes()
        PickTap.Choose, PickTap.Uploads -> Unit // The screen opens these.
    }

    private fun byHand(how: (ByHand) -> ByHand) = desk.change { it.copy(byHand = how(it.byHand)) }

    private suspend fun opened(): Heard<BulkPick> = try {
        val about = calls.must { getDrama(drama) }
        val episodes = calls.must { listEpisodes(drama) }.episodes
        // Nobody has declared anything yet: the server knows no such page.
        val declared = calls.ask { getDramaRights(drama) } is Heard.Value
        val taken = episodes.associate { it.number.toInt() to it.season.toInt() }
        Heard.Value(BulkPick(Drama(about.revision, taken, about.rating != null, declared)), null)
    } catch (e: Refusal) {
        Heard.No(e.fault)
    }

    private fun yes() {
        val pick = desk.now ?: return
        if (pick.marked.isNotEmpty() || !pick.answered || pick.step == Step.Sending) return
        desk.change { it.copy(step = Step.Sending) }
        scope.launch {
            val step = try {
                answers(pick)
                send(drafts(pick))
                Step.Made(pick.ready.size)
            } catch (e: Refusal) {
                Step.Failed(e.fault)
            }
            desk.change { it.copy(step = step) }
        }
    }

    /** What was saved is not asked again, also when a later step fails. */
    private suspend fun answers(pick: BulkPick) {
        val form = pick.form
        if (!pick.drama.rated) {
            val saved = calls.must { editDrama(drama, "\"${pick.drama.revision}\"", EditDramaBody(rating = form.rating)) }
            desk.change { it.copy(drama = it.drama.copy(revision = saved.revision, rated = true)) }
        }
        val (picture, story, music) = Triple(form.picture ?: return, form.story ?: return, form.music ?: return)
        if (pick.drama.declared) return
        val proof = form.proof.trim().takeIf { form.licensed }
        calls.must { declareDramaRights(drama, DeclareDramaRightsBody(picture, story, music, proof)) }
        desk.change { it.copy(drama = it.drama.copy(declared = true)) }
    }

    private suspend fun drafts(pick: BulkPick): List<DraftFile> {
        val bodies = pick.ready.chunked(100) { rows ->
            AddEpisodesBody(
                rows.map {
                    val read = it.file.read
                    AddEpisodesBodyEpisode(read.title.ifEmpty { null }, read.season?.toLong(), it.number?.toLong())
                },
            )
        }
        if (wish.map { it.first } != bodies) wish = bodies.map { it to RetryKey.fresh() }
        val made = wish.flatMap { (body, key) -> calls.must { addEpisodes(drama, key, body) }.episodes }
            .associate { it.number.toInt() to it.id }
        return pick.ready.mapNotNull { row ->
            val number = row.number ?: return@mapNotNull null
            made[number]?.let { DraftFile(drama, it, number, row.file) }
        }
    }
}

/**
 * Gives each file its number: the one typed by hand, else the one in its name. A season that begins at 1 again goes on
 * after the last number of the season before. [taken] are the numbers that the drama has, with their season.
 */
internal fun place(files: List<Picked>, taken: Map<Int, Int>, byHand: ByHand = ByHand()): List<PickedRow> {
    val starts = starts(files, taken)
    val used = HashSet<Int>()
    val rows = files.map { file ->
        val read = file.read.number?.plus(starts[file.read.season] ?: 0)
        val typed = file.uri in byHand.numbers
        val number = (if (typed) byHand.numbers[file.uri] else read)?.takeIf { it in 1..MOST_EPISODES }
        PickedRow(file, number, typed, file.uri in byHand.left)
    }
    // The names first and the shorter one before its copy: whoever types a number that is used sees it at his own file.
    return rows.sortedWith(compareBy({ it.typed }, { it.file.name.length }, { it.file.name }))
        .map { if (it.left) it else it.copy(mark = mark(it, taken, used)) }
        .sortedWith(compareBy({ it.number ?: Int.MAX_VALUE }, { it.file.name }))
}

private fun mark(row: PickedRow, taken: Map<Int, Int>, used: MutableSet<Int>): Mark? = when {
    row.number == null -> if (row.file.read.doubtful && !row.typed) Mark.DOUBTFUL else Mark.MISSING
    row.number in taken -> Mark.TAKEN
    !used.add(row.number) -> Mark.DOUBLE
    else -> null
}

/** What is added to the numbers of each season. */
private fun starts(files: List<Picked>, taken: Map<Int, Int>): Map<Int?, Int> {
    val starts = HashMap<Int?, Int>()
    var last = 0
    val seasons = files.map { it.read }.filter { it.season != null && it.number != null }.groupBy { it.season ?: 0 }
    for ((season, reads) in seasons.toSortedMap()) {
        last = maxOf(last, taken.filterValues { it < season }.keys.maxOrNull() ?: 0)
        val numbers = reads.mapNotNull { it.number }
        starts[season] = if (numbers.min() <= last) last else 0
        last = numbers.max() + (starts[season] ?: 0)
    }
    return starts
}
