package dev.tribe.app.watch

/** Typed text that must not be lost. [version] and [operation] belong to a text that waits to be sent to the server. */
internal class DraftRow(val name: String, val body: String, val version: String? = null, val operation: String? = null)

/** The table `drafts`: comments, forms and drafts of a creator, each under a name that its page chooses. */
internal class Drafts(private val db: ViewerDb, private val now: () -> Long = System::currentTimeMillis) {
    /** A text over [LONGEST] letters is not kept: no field of the app is that long, and SQLite could not read it back. */
    suspend fun keep(row: DraftRow) {
        if (row.body.length > LONGEST) return
        db.write(TABLE) {
            execSQL(
                "insert or replace into drafts values (?, ?, ?, ?, ?)",
                with(row) { arrayOf<Any?>(name, body, version, operation, now()) },
            )
        }
    }

    suspend fun read(name: String): DraftRow? = named("name = ?", name).firstOrNull()

    /** All rows whose name begins with [start], the newest last. */
    suspend fun begins(start: String): List<DraftRow> = named("substr(name, 1, length(?1)) = ?1", start)

    suspend fun drop(name: String) = db.write(TABLE) { execSQL("delete from drafts where name = ?", arrayOf(name)) }

    private suspend fun named(rule: String, value: String): List<DraftRow> = db.read {
        all("select name, body, version, operation from drafts where $rule order by at", value) {
            DraftRow(it.getString(0), it.getString(1), it.text(2), it.text(3))
        }
    }

    companion object {
        /** Letters of Hindi take three bytes, and a row has to fit into the two megabytes of a cursor. */
        const val LONGEST = 300_000
        private const val TABLE = "drafts"
    }
}
