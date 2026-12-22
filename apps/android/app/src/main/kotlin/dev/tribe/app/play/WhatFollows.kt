package dev.tribe.app.play

import dev.tribe.app.GoneReason
import dev.tribe.app.Open
import dev.tribe.app.PlayEvent
import dev.tribe.app.PlayItem
import dev.tribe.app.Played
import dev.tribe.app.Target
import dev.tribe.contracts.GetPublicDramaAnswer
import java.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChangedBy
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** What stands over the last picture of an episode when the next one does not start by itself. */
internal sealed interface After {
    /**
     * [next] waits for a tap. [away]: what the server says about the numbers before it that are gone. [alone]: nobody has
     * touched the phone for so long that play has stopped.
     */
    class Waits(val next: PlayItem, val title: String, val away: List<Words>, val alone: Boolean) : After

    /**
     * Nothing more is out. [again]: the episode that "watch again" starts. [at]: when the next one comes, if that is set.
     * [others]: what else to watch.
     */
    class End(
        val drama: GetPublicDramaAnswer,
        val again: PlayItem,
        val at: Instant?,
        val others: Flow<List<OtherDrama>>,
    ) : After
}

/**
 * What comes after the episode that runs. It stands beside the player and not on a page, because the small window and the
 * dark screen have none. In the middle of a drama the next episode starts by itself; at its end nothing does (ruling 7).
 */
internal class WhatFollows(
    private val owner: PlayerOwner,
    private val autoplay: Autoplay,
    private val others: OtherDramas,
    private val find: (drama: String) -> RunningDrama,
) {
    private val shown = MutableStateFlow<After?>(null)
    private val ready = MutableStateFlow<PlayItem?>(null)
    private var running: RunningDrama? = null

    /** The card over the picture; null while an episode runs or a wall stands. */
    val after: StateFlow<After?> = shown.asStateFlow()

    /** The next episode with its address, for whoever loads ahead; null when it may not be loaded. */
    val next: StateFlow<PlayItem?> = ready.asStateFlow()

    fun start(scope: CoroutineScope) = scope.launch {
        owner.state.distinctUntilChangedBy { it.item?.episode to it.phase.takeIf(STOPS::contains) }.collectLatest { state ->
            val item = state.item
            if (item != null && state.phase == Phase.ENDED) follow(item, asked = false) else begin(item)
        }
    }

    /** The viewer goes on himself: a swipe, a button, an action of the reader. */
    suspend fun forward() {
        (shown.value as? After.Waits)?.let { return owner.open(it.next) }
        val item = owner.state.value.item ?: return
        withTimeoutOrNull(SWIPE_MS) { look(item) }
        follow(item, asked = true)
    }

    /** From a card back to its episode, from an episode to the one before it. False: this is the first. */
    suspend fun back(): Boolean {
        val item = owner.state.value.item ?: return false
        if (shown.value != null) {
            shown.value = null
            owner.play()
            return true
        }
        val drama = drama(item)
        if (drama.page == null) drama.read()
        val number = drama.previous(item.number) ?: return false
        if (drama.item(number) == null) drama.learn(number)
        owner.open(drama.item(number) ?: return true)
        return true
    }

    /** The answer to a watch record names the episodes that were taken down: they stop, also when they are wholly loaded. */
    fun stop(gone: Collection<String>) {
        val item = owner.state.value.item?.takeIf { it.episode in gone } ?: return
        owner.open(item.with(Open.Gone(GoneReason.UNAVAILABLE)))
    }

    private suspend fun begin(item: PlayItem?) {
        shown.value = null
        ready.value = null
        if (item == null) return
        // The first picture has the line for itself.
        owner.events.first { it.item.episode == item.episode && it.event.isMoving() }
        look(item, again = false)
        while (true) {
            owner.events.first { it.item.episode == item.episode && it.isNearTheEnd() }
            look(item)
            delay(LIFE_MS)
        }
    }

    /**
     * What is out may have changed while the episode ran, so just before its end the order is read [again]: from the edge,
     * and never from our API.
     */
    private suspend fun look(item: PlayItem, again: Boolean = true) {
        val drama = drama(item)
        val gone = if (again || drama.page == null) drama.read() else null
        if (gone != null) return owner.open(item.with(Open.Gone(gone)))
        ready.value = drama.prepare(item.number)
        if (drama.next(item.number) !is Next.Episode) others.look(item.drama, drama.page?.nextDramaId)
    }

    private suspend fun follow(item: PlayItem, asked: Boolean) {
        val drama = drama(item)
        when (val next = drama.next(item.number)) {
            // The page has not come: the door says what there is, or that there is no line.
            null -> owner.open(Target(item.drama, item.number + 1))
            is Next.Episode -> goOn(drama, next, asked)
            is Next.Soon -> end(item, next.at, asked)
            Next.End -> end(item, null, asked)
        }
    }

    private suspend fun goOn(drama: RunningDrama, next: Next.Episode, asked: Boolean) {
        val item = drama.item(next.number) ?: return owner.open(Target(drama.id, next.number))
        val away = drama.away(next.away)
        val alone = !asked && autoplay.alone
        // A wall starts nothing, so only a gap is named before it.
        val waits = away.isNotEmpty() || next.open && !asked && (alone || !autoplay.starts())
        if (!waits) return owner.open(item)
        owner.pause()
        shown.value = After.Waits(item, drama.title(next.number), away, alone)
    }

    private suspend fun end(item: PlayItem, at: Instant?, asked: Boolean) {
        val page = drama(item).page ?: return
        val again = if (page.completed) page.offered()?.first ?: item else item
        owner.pause()
        shown.value = After.End(page, again, at, others.beside(page.id, page.nextDramaId))
        if (!asked) others.finished(page.id)
    }

    private fun drama(item: PlayItem): RunningDrama =
        running?.takeIf { it.id == item.drama } ?: find(item.drama).also { running = it }

    private fun PlayEvent.isMoving() = this is PlayEvent.FirstFrame || this is PlayEvent.Moving

    private fun Played.isNearTheEnd(): Boolean {
        val length = owner.lengthMs ?: item.face.lengthMs ?: return false
        return event is PlayEvent.Moving && length - placeMs <= NEAR_MS
    }

    private companion object {
        val STOPS = setOf(Phase.ENDED, Phase.SHUT)

        /** The answers of the edge live this long on the phone, so what is read this near to the end still holds at the end. */
        const val LIFE_MS = 10_000L
        const val NEAR_MS = 8_000L

        /** A swipe waits this long at most for the newest order; the edge itself refuses what is held. */
        const val SWIPE_MS = 400L
    }
}
