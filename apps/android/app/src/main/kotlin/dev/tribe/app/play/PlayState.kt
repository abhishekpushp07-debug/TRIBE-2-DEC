package dev.tribe.app.play

import dev.tribe.app.Fault
import dev.tribe.app.PlayItem
import dev.tribe.app.Target

/** What the player does now. */
internal enum class Phase {
    /** Nothing to show yet: the episode of the target is being looked up. */
    FINDING,

    /** The episode is known, its first picture is on the way. */
    OPENING,
    PLAYING,
    PAUSED,

    /** It wants to run and has nothing to show. */
    WAITING,
    ENDED,

    /** This viewer may not see it now: `item.open` says why, the page shows the wall, the age step or the card "gone". */
    SHUT,

    /** [PlayState.fault] says why; a retry begins again. */
    FAILED,
}

/** What the player page shows. Without a [target] there is no player page. */
internal data class PlayState(
    val target: Target? = null,
    val item: PlayItem? = null,
    val phase: Phase = Phase.FINDING,
    val fault: Fault? = null,
    /** The first picture is out, so the cover may go. */
    val pictured: Boolean = false,
    /** Width through height of the picture. */
    val shape: Float = 9f / 16f,
)
