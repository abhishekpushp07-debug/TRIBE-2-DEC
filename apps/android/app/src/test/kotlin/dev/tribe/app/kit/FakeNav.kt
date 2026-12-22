package dev.tribe.app.kit

import dev.tribe.app.Action
import dev.tribe.app.Nav
import dev.tribe.app.PlayItem
import dev.tribe.app.Screen
import dev.tribe.app.SheetPage
import dev.tribe.app.Target

/** Writes down what a page asked of the shell. */
internal class FakeNav : Nav {
    val opened = mutableListOf<Screen>()
    val played = mutableListOf<Target>()
    val sheets = mutableListOf<SheetPage>()
    val said = mutableListOf<Int>()
    var backs = 0

    override fun open(screen: Screen) {
        opened += screen
    }

    override fun play(target: Target) {
        played += target
    }

    override fun play(item: PlayItem, second: Int?) {
        played += Target(item.drama, item.number, second)
    }

    override fun back() {
        backs++
    }

    override fun show(sheet: SheetPage) {
        sheets += sheet
    }

    override fun say(text: Int, action: Action?) {
        said += text
    }
}
