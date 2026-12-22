package dev.tribe.app.watch

/** One watch record as it goes to the server: [body] is its JSON, [id] makes the server count it once. */
internal class Record(val id: String, val episode: String, val at: Long, val body: String)

/** The table `records`: a row is written while the episode runs and goes only after the server has said yes to it. */
internal class Records(private val db: ViewerDb) {
    /** Writes the running record again; the same [Record.id] is the same row. [closed]: nothing more will be added. */
    suspend fun put(record: Record, closed: Boolean) = db.write(TABLE) {
        execSQL(
            "insert or replace into records values (?, ?, ?, ?, ?)",
            with(record) { arrayOf<Any>(id, episode, at, body, closed.asInt()) },
        )
    }

    /** After a killed process nobody adds to an open row any more. */
    suspend fun closeAll() = db.write(TABLE) { execSQL("update records set closed = 1 where closed = 0") }

    /** The oldest closed rows. */
    suspend fun waiting(most: Int = 20): List<Record> = db.read {
        all("select id, episode, at, body from records where closed = 1 order by at limit $most") {
            Record(it.getString(0), it.getString(1), it.getLong(2), it.getString(3))
        }
    }

    suspend fun drop(ids: List<String>) = db.write(TABLE) {
        execSQL("delete from records where id in (${ids.joinToString { "?" }})", ids.toTypedArray<Any>())
    }

    private companion object {
        const val TABLE = "records"
    }
}
