package dev.tribe.app

/** What happened on the player page, in the order in which it happened. The meter makes the watch record from it. */
internal sealed interface PlayEvent {
    /** A person asked for this episode; the wait for the first picture begins. */
    data object Tapped : PlayEvent

    data object FirstFrame : PlayEvent

    /** The picture runs from second [ms] of the episode on. */
    data class Moving(val ms: Long) : PlayEvent

    /** It wanted to run and had nothing to show. */
    data object Waiting : PlayEvent

    data object Paused : PlayEvent

    data object Sought : PlayEvent

    data object Ended : PlayEvent

    /** The viewer went away before the end. */
    data object Left : PlayEvent

    data class Failed(val cause: Fault) : PlayEvent
}

/** One [event] with its episode, the place in it and the phone's time since its start (`elapsedRealtime`). */
internal class Played(val item: PlayItem, val event: PlayEvent, val placeMs: Long, val at: Long)
