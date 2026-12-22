package dev.tribe.app.play

import dev.tribe.app.net.Heard
import dev.tribe.app.net.Pages
import dev.tribe.app.net.Wish
import dev.tribe.app.watch.Viewers
import dev.tribe.contracts.Api
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flow

/**
 * What to watch beside a drama: first the one that its creator chose, then the twenty that are most like it. The answers are
 * the same for everybody; this phone takes out what its viewer does not want to see, and without a line it has the last copy.
 */
internal class OtherDramas(private val pages: Pages, private val viewers: Viewers) {
    /** The best first, and again after each change of what the viewer has hidden or finished. [pick]: the creator's choice. */
    fun beside(drama: String, pick: String?): Flow<List<OtherDrama>> {
        val hidden = viewers.watch { it.wishes.wanted(Wish.HIDE_DRAMA.name, Wish.HIDE_CHANNEL.name) }
        val finished = viewers.watch { it.finished.watch() }
        return combine(offered(drama, pick), hidden, finished) { all, hid, done -> all.without(hid, done + drama) }
    }

    /** Brings the answers onto this phone, so that the end of the episode waits for nobody. */
    suspend fun look(drama: String, pick: String?) = offered(drama, pick).collect {}

    suspend fun finished(drama: String) = viewers.now().finished.keep(drama)

    private fun offered(drama: String, pick: String?): Flow<List<OtherDrama>> = flow {
        var first: OtherDrama? = null
        if (pick != null) {
            pages.ask { Api(it).getPublicDrama(pick) }.collect { if (it is Heard.Value) first = it.value.offered() }
        }
        pages.ask { Api(it).getRelated(drama) }.collect { heard ->
            val related = (heard as? Heard.Value)?.value?.dramas?.mapNotNull { it.offered() }
            if (related != null) emit(listOfNotNull(first) + related)
        }
    }
}

/** What is left for a viewer: each drama once, none that he [hid], itself or its channel, and none that he is [done] with. */
internal fun List<OtherDrama>.without(hid: Set<String>, done: Set<String>): List<OtherDrama> =
    filter { it.id !in done && it.id !in hid && it.channel !in hid }.distinctBy { it.id }
