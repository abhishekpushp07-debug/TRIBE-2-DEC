package dev.tribe.app.play

import dev.tribe.app.Again
import dev.tribe.app.Fault
import dev.tribe.app.GoneReason
import dev.tribe.app.Open
import dev.tribe.app.PlayItem
import dev.tribe.app.net.Heard
import dev.tribe.app.net.Pages
import dev.tribe.contracts.Api
import dev.tribe.contracts.GetPublicDramaAnswer
import dev.tribe.contracts.GetPublicDramaEpisode
import dev.tribe.contracts.GetPublicDramaOrder

/**
 * The drama that is open in the player: the order of its episodes and their cards, from the one answer that everybody gets.
 * It holds the address of each free episode, so going on from one to the next asks our API nothing.
 */
internal class RunningDrama(val id: String, private val pages: Pages, private val again: Again) {
    var page: GetPublicDramaAnswer? = null
        private set
    private var cards = emptyMap<Int, GetPublicDramaEpisode>()

    /** What the door said last about the numbers for which the answer names no address. */
    private val doors = HashMap<Int, Open>()

    /**
     * What is out now. The answer lives ten seconds on this phone; within them nobody is asked. Says why the drama is gone,
     * if it is.
     */
    suspend fun read(): GoneReason? {
        var gone: GoneReason? = null
        pages.ask { Api(it).getPublicDrama(id) }.collect { heard ->
            when (heard) {
                is Heard.Value -> page = heard.value.also { keep(it.episodes) }
                is Heard.No -> gone = (heard.fault as? Fault.Gone)?.reason
            }
        }
        return gone
    }

    /** Asks for whatever is not known yet of the episode after [number]. What comes back may be loaded before its start. */
    suspend fun prepare(number: Int): PlayItem? {
        val next = next(number) as? Next.Episode ?: return null
        learn(next.number)
        val card = card(next.number) ?: return null
        if (card.open is Open.Checking) doors[next.number] = again.ask(card)
        return card.with(doors[next.number] ?: card.open).takeIf { it.open is Open.Yes }
    }

    fun next(number: Int): Next? = page?.order?.next(number) { doors[it] is Open.Yes }

    fun previous(number: Int): Int? = page?.order?.previous(number)

    /** Brings the card of [number] onto this phone, if the drama is so long that it did not come with the page. */
    suspend fun learn(number: Int) {
        val after = page?.order?.pageOf(number) ?: return
        pages.ask { Api(it).listPublicEpisodes(id, after) }.collect { if (it is Heard.Value) keep(it.value.episodes) }
    }

    /**
     * An episode as the player takes it, or null when its card has not come yet. A no of the door stands; a yes may have
     * been taken back since, so the player asks for it again when the episode starts.
     */
    fun item(number: Int): PlayItem? = card(number)?.let { card ->
        doors[number]?.takeIf { it !is Open.Yes }?.let(card::with) ?: card
    }

    fun title(number: Int): String = cards[number]?.title.orEmpty()

    /** What the server says about those of [numbers] that were out and are gone. */
    fun away(numbers: List<Int>): List<Words> =
        page?.away.orEmpty().filter { it.number.toInt() in numbers }.map { Words(it.words.en, it.words.hi) }

    private fun card(number: Int): PlayItem? = cards[number]?.let { page?.item(it) }

    private fun keep(episodes: List<GetPublicDramaEpisode>) {
        cards = cards + episodes.associateBy { it.number.toInt() }
    }
}

/**
 * The cards come fifty at a time, the first ones with the drama itself. Each page begins after the last number of the one
 * before it, so that all phones ask the edge for the same few pages. Null: the card came with the drama.
 */
internal fun GetPublicDramaOrder.pageOf(number: Int): Long? {
    val out = released.flatMap { it.first()..it.last() }
    val place = out.indexOf(number.toLong())
    return if (place < CARDS) null else out[place - place % CARDS - 1]
}

private const val CARDS = 50
