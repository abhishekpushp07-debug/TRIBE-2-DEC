package dev.tribe.app

/**
 * One way in for links, alerts, shares, the media card and every "play" on a page: a drama, an episode by its number and
 * a second inside it. Without an episode the app opens where this viewer stands, without a second it opens at his place.
 */
internal data class Target(val drama: String, val episode: Int? = null, val second: Int? = null) {
    /** `drama/episode/second`, for a saved player and for an [android.content.Intent]. */
    val line: String get() = "$drama/${episode ?: ""}/${second ?: ""}"

    companion object {
        /** Null for a text that names no drama. */
        fun of(line: String): Target? {
            val parts = line.split("/")
            val drama = parts.first().takeIf { it.isNotBlank() } ?: return null
            return Target(drama, parts.whole(1), parts.whole(2))
        }

        private fun List<String>.whole(index: Int): Int? = getOrNull(index)?.toIntOrNull()?.takeIf { it >= 0 }
    }
}
