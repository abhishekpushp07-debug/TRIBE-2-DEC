package dev.tribe.app.shell

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import dev.tribe.app.Action
import dev.tribe.app.Arrival
import dev.tribe.app.Holder
import dev.tribe.app.Nav
import dev.tribe.app.PlayItem
import dev.tribe.app.Screen
import dev.tribe.app.SheetPage
import dev.tribe.app.Target
import dev.tribe.app.play.PlayerOwner

/** One line at the bottom; a new one is a new object, so the same words twice are said twice. */
internal class Said(val text: Int, val action: Action?)

/**
 * What lies on the screen, one layer over the other: the page of a tab, the player, a sheet, one line. This one place
 * decides what Back closes: the sheet, the player, the page, the first tab, and then it is Android's turn.
 */
internal class ShellModel(val player: PlayerOwner, saved: Stacks = Stacks()) : Nav {
    var stacks: Stacks by mutableStateOf(saved)
        private set
    var sheet: SheetPage? by mutableStateOf(null)
        private set
    var line: Said? by mutableStateOf(null)
        private set
    private val holders = HashMap<String, Holder>()

    /** What the page [key] has loaded; it goes when the page leaves its stack. */
    fun holder(key: String): Holder = holders.getOrPut(key, ::Holder)

    /** A page that is opened from the player closes it; the place in the episode is kept. */
    override fun open(screen: Screen) {
        closeSheet()
        if (player.state.value.target != null) player.close()
        move(stacks.open(screen))
    }

    fun choose(tab: Tab) {
        closeSheet()
        move(stacks.choose(tab))
    }

    override fun play(target: Target) {
        closeSheet()
        player.open(target)
    }

    override fun play(item: PlayItem, second: Int?) {
        closeSheet()
        player.open(item, second)
    }

    fun arrive(arrival: Arrival) = when (arrival) {
        is Arrival.Page -> open(arrival.screen)
        is Arrival.Video -> play(arrival.target)
    }

    override fun back() {
        when {
            sheet != null -> closeSheet()
            player.state.value.target != null -> player.close()
            else -> stacks.back()?.let(::move)
        }
    }

    override fun show(sheet: SheetPage) {
        this.sheet = sheet
    }

    fun closeSheet() {
        sheet = null
    }

    override fun say(text: Int, action: Action?) {
        line = Said(text, action)
    }

    /** The line has been there long enough; a newer one stays. */
    fun said(old: Said) {
        if (line === old) line = null
    }

    private fun move(next: Stacks) {
        stacks = next
        val gone = holders.keys - next.keys.toSet()
        gone.forEach { holders.remove(it)?.close() }
    }

    /** The open player first, then the stacks: enough to stand there again after Android has ended the process. */
    fun lines(): List<String> = listOf(player.state.value.target?.copy(second = null)?.line.orEmpty()) + stacks.lines

    companion object {
        fun of(lines: List<String>, player: PlayerOwner): ShellModel {
            val target = lines.firstOrNull()?.let(Target::of)
            // Only the process that was ended has lost its player.
            if (target != null && player.state.value.target == null) player.open(target)
            return ShellModel(player, Stacks.of(lines.drop(1)))
        }
    }
}
