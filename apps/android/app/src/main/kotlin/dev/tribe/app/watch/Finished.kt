package dev.tribe.app.watch

import kotlinx.coroutines.flow.Flow

/** The table `finished`: dramas of which this viewer has seen everything that was out. They are not offered to him again. */
internal class Finished(private val db: ViewerDb) {
    suspend fun keep(drama: String) = db.write(TABLE) {
        execSQL("insert or ignore into finished values (?)", arrayOf(drama))
    }

    fun watch(): Flow<Set<String>> =
        db.watch(TABLE) { all("select drama from finished") { it.getString(0) }.toSet() }

    private companion object {
        const val TABLE = "finished"
    }
}
