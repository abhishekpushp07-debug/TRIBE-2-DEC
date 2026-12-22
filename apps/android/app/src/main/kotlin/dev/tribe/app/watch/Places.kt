package dev.tribe.app.watch

import android.database.Cursor
import kotlinx.coroutines.flow.Flow

/** Where a viewer stands in one episode. */
internal data class Place(
    val drama: String,
    val episode: String,
    val number: Int,
    val placeMs: Long,
    val lengthMs: Long?,
    val finished: Boolean,
)

/** The table `places`: the player writes it while an episode runs, every list that shows "go on watching" reads it. */
internal class Places(private val db: ViewerDb, private val now: () -> Long = System::currentTimeMillis) {
    suspend fun keep(place: Place) = db.write(TABLE) {
        execSQL(
            "insert or replace into places values (?, ?, ?, ?, ?, ?, ?)",
            with(place) { arrayOf<Any?>(episode, drama, number, placeMs, lengthMs, finished.asInt(), now()) },
        )
    }

    suspend fun of(episode: String): Place? =
        db.read { all("$SELECT where episode = ?", episode, one = ::place).firstOrNull() }

    /** The episode of [drama] that was watched last. */
    suspend fun last(drama: String): Place? =
        db.read { all("$SELECT where drama = ? order by at desc limit 1", drama, one = ::place).firstOrNull() }

    /** One place for each drama, the newest first. */
    fun recent(most: Int): Flow<List<Place>> = db.watch(TABLE) {
        all("$SELECT group by drama having at = max(at) order by at desc limit $most", one = ::place)
    }

    private companion object {
        const val TABLE = "places"
        const val SELECT = "select drama, episode, number, place_ms, length_ms, finished from places"
    }
}

private fun place(row: Cursor) = Place(
    drama = row.getString(0),
    episode = row.getString(1),
    number = row.getInt(2),
    placeMs = row.getLong(3),
    lengthMs = row.whole(4),
    finished = row.getInt(5) == 1,
)
