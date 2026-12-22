package dev.tribe.app.glass

internal enum class Scene { CLASS, CLUB, FEED, PLAYER, PAYWALL }

/** Keep the entry scene plus the most recent visits, even on long comparison sessions. */
internal data class SceneHistory(
    private val visits: List<Scene> = emptyList(),
    val snapshot: PlayerState? = null,
) {
    val current = visits.lastOrNull() ?: Scene.CLASS
    val canGoBack = visits.isNotEmpty()

    private fun move(next: List<Scene>) =
        SceneHistory(next, if (current == Scene.PLAYER || next.isEmpty()) null else snapshot)

    fun open(scene: Scene): SceneHistory =
        if (scene == current) this else move((visits + scene).takeLast(Scene.entries.size))

    fun back(): SceneHistory = if (canGoBack) move(visits.dropLast(1)) else this

    // Returning to Feed replaces every previous player visit, including a visit from the picker.
    fun minimize(state: PlayerState): SceneHistory =
        if (current == Scene.PLAYER) SceneHistory(listOf(Scene.FEED), state) else this

    fun dismiss(): SceneHistory = copy(snapshot = null)
}
