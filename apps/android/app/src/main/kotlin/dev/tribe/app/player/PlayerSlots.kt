package dev.tribe.app.player

import androidx.compose.runtime.Composable
import dev.tribe.app.PlayItem
import dev.tribe.app.play.PlayState
import dev.tribe.app.play.PlayerOwner

/** What a part on the player page may read and do. */
internal class PlayerRoom(val owner: PlayerOwner, val state: PlayState, val item: PlayItem)

/** One part on the player page, drawn by the folder that it belongs to. */
internal typealias PlayerPart = @Composable (PlayerRoom) -> Unit

/**
 * The named places on the player page. The page itself knows no other folder; `shell/PlayerParts.kt` says who draws what,
 * one line for each part, in the order from top to bottom.
 */
internal class PlayerSlots(
    /** Round buttons at the right edge: like, comments, save, share, more. */
    val rail: List<PlayerPart> = emptyList(),
    /** One line at the bottom: what was said, who is speaking, a poll. */
    val line: List<PlayerPart> = emptyList(),
    /** Over the last picture when an episode has ended. */
    val end: List<PlayerPart> = emptyList(),
    /** In the place of the video when `item.open` is not a yes: wall, age step, lock, "gone". */
    val shut: List<PlayerPart> = emptyList(),
)

/** What an open sheet may ask of the player page. As they stand here, the values change nothing. */
internal data class SheetRoom(
    /** Pixels that the sheet takes at the bottom, measured by the shell; the video keeps its shape above it. */
    val height: Int = 0,
    /** The screen reader finds only the sheet. */
    val hidesPlayer: Boolean = false,
    /** The next episode waits until the sheet is closed. */
    val holdsNext: Boolean = false,
    /** Nobody may go further than this second as long as the sheet is open. */
    val latestSecond: Int? = null,
)
