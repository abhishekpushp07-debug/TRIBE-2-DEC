package dev.tribe.app.glass

internal enum class Scene { CLASS, CLUB, FEED, PLAYER, PAYWALL }

/** Keep the entry scene plus the most recent visits, even on long comparison sessions. */
internal data class SceneHistory(private val visits: List<Scene> = emptyList()) {
    val current = visits.lastOrNull() ?: Scene.CLASS
    val canGoBack = visits.isNotEmpty()

    fun open(scene: Scene): SceneHistory =
        if (scene == current) this else SceneHistory((visits + scene).takeLast(Scene.entries.size))

    fun back(): SceneHistory = if (canGoBack) SceneHistory(visits.dropLast(1)) else this
}
