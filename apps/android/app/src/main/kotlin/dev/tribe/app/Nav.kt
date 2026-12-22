package dev.tribe.app

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import dev.tribe.app.player.SheetRoom

/** What a screen may ask of the app around it. The shell answers at once, on the main thread. */
internal interface Nav {
    /** Another page of this tab. The first page of a tab changes to that tab. */
    fun open(screen: Screen)

    /** The one way to a video that starts with a name: a link, an alert, a share, "go on watching". */
    fun play(target: Target)

    /** The way to a video that a card already holds: no question to the server. */
    fun play(item: PlayItem, second: Int? = null)

    /** Same as the phone's own Back. */
    fun back()

    /** Lays a sheet over the page or the player; one at a time. The video goes on. */
    fun show(sheet: SheetPage)

    /** One line at the bottom for a few seconds, with one thing to do at most. */
    fun say(@StringRes text: Int, action: Action? = null)
}

/**
 * The inside of a sheet: its [title] is spoken and drawn, [content] scrolls and may close it. [room] is what it asks of the
 * player below it, read again whenever something that it reads changes: `{ SheetRoom(holdsNext = typing) }`.
 */
internal class SheetPage(
    @StringRes val title: Int,
    val room: () -> SheetRoom = { SheetRoom() },
    val content: @Composable (close: () -> Unit) -> Unit,
)

/** A word on a button and what it does. */
internal class Action(@StringRes val label: Int, val act: () -> Unit)
