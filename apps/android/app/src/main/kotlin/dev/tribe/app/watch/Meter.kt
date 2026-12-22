package dev.tribe.app.watch

import dev.tribe.app.PlayEvent
import dev.tribe.app.Played
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.launch

/**
 * Listens to the player and writes what was watched: the place of this viewer, and the record that the server counts. It
 * asks nothing of the player and the player knows nothing of it.
 */
internal class Meter(private val events: Flow<Played>, private val viewer: suspend () -> Viewer) {
    fun start(scope: CoroutineScope) {
        scope.launch { events.collect(::hear) }
    }

    private suspend fun hear(played: Played) {
        val finished = played.event is PlayEvent.Ended
        if (played.event is PlayEvent.Tapped || played.event is PlayEvent.Failed) return
        val item = played.item
        viewer().places.keep(
            Place(item.drama, item.episode, item.number, played.placeMs, item.face.lengthMs, finished),
        )
    }
}
