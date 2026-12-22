package dev.tribe.app.shell

import dev.tribe.app.Screen

/** The four tabs, each with the page it begins with. */
internal enum class Tab(val root: Screen) {
    HOME(Screen.Home),
    SWIPE(Screen.Swipe),
    FOLLOWING(Screen.Following),
    YOU(Screen.You),
}

/**
 * Where the viewer is: a tab, and behind each tab the pages opened on top of its first one. A value, so every rule is a
 * plain test; [lines] keeps it over a killed process.
 */
internal data class Stacks(val tab: Tab = Tab.HOME, private val opened: Map<Tab, List<Screen>> = emptyMap()) {
    /** The pages of the tab on the screen, the first one at the bottom. */
    val pages: List<Screen> get() = pagesOf(tab)

    val top: Screen get() = pages.last()

    /** One name for each page in every stack: the same page opened twice is two pages. */
    val keys: List<String> get() = Tab.entries.flatMap(::keysOf)

    val topKey: String get() = keysOf(tab).last()

    fun pagesOf(tab: Tab): List<Screen> = listOf(tab.root) + opened[tab].orEmpty()

    private fun keysOf(tab: Tab) = pagesOf(tab).mapIndexed { depth, page -> "${tab.name} $depth ${page.line}" }

    /** The first page of a tab changes to that tab; the page that is already on top stays there once. */
    fun open(screen: Screen): Stacks {
        val root = Tab.entries.find { it.root == screen }
        return when {
            root != null -> copy(tab = root)
            screen == top -> this
            else -> with(tab, opened[tab].orEmpty() + screen)
        }
    }

    /** A tab comes back where it was left; the tab on the screen, tapped again, goes to its first page. */
    fun choose(next: Tab): Stacks = if (next == tab) with(tab, emptyList()) else copy(tab = next)

    /** The page below, then the first tab, then null: Android's turn. */
    fun back(): Stacks? {
        val above = opened[tab].orEmpty()
        return when {
            above.isNotEmpty() -> with(tab, above.dropLast(1))
            tab != Tab.HOME -> copy(tab = Tab.HOME)
            else -> null
        }
    }

    /** The tab on the screen, then each opened page behind the number of its tab. */
    val lines: List<String>
        get() = listOf(tab.name) + opened.flatMap { (tab, pages) -> pages.map { "${tab.name} ${it.line}" } }

    private fun with(tab: Tab, pages: List<Screen>) = copy(opened = opened + (tab to pages))

    companion object {
        /** Leaves out what this version does not know. */
        fun of(lines: List<String>): Stacks {
            val tab = lines.firstOrNull()?.let(::tab) ?: Tab.HOME
            val pages = lines.drop(1).mapNotNull { line ->
                val home = tab(line.substringBefore(' '))
                val screen = Screen.of(line.substringAfter(' '))
                if (home == null || screen == null) null else home to screen
            }
            return Stacks(tab, pages.groupBy({ it.first }, { it.second }))
        }

        private fun tab(name: String): Tab? = Tab.entries.find { it.name == name }
    }
}
