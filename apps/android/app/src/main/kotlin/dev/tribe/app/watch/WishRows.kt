package dev.tribe.app.watch

import kotlinx.coroutines.flow.Flow

/** The last wish for one target. [at] tells an older wish from the one that replaced it while it was being sent. */
internal class WishRow(val kind: String, val target: String, val on: Boolean, val at: Long)

/** The table `wishes`: one row for each thing that a viewer said yes or no to. */
internal class WishRows(private val db: ViewerDb, private val now: () -> Long = System::nanoTime) {
    suspend fun put(kind: String, target: String, on: Boolean) = db.write(TABLE) {
        execSQL("insert or replace into wishes values (?, ?, ?, 0, ?)", arrayOf<Any>(kind, target, on.asInt(), now()))
    }

    fun watch(kind: String, target: String): Flow<Boolean?> = db.watch(TABLE) {
        all("select wanted from wishes where kind = ? and target = ?", kind, target) { it.getInt(0) == 1 }.firstOrNull()
    }

    /** Everything that this viewer said yes to by one of the [kinds]. */
    fun wanted(vararg kinds: String): Flow<Set<String>> = db.watch(TABLE) {
        all("select target from wishes where wanted = 1 and kind in (${kinds.joinToString { "?" }})", *kinds) { it.getString(0) }
            .toSet()
    }

    /** The oldest first. */
    suspend fun waiting(): List<WishRow> = db.read {
        all("select kind, target, wanted, at from wishes where sent = 0 order by at limit 200") {
            WishRow(it.getString(0), it.getString(1), it.getInt(2) == 1, it.getLong(3))
        }
    }

    suspend fun sent(row: WishRow) = db.write(TABLE) {
        execSQL("update wishes set sent = 1 where kind = ? and target = ? and at = ?", row.key())
    }

    suspend fun drop(row: WishRow) = db.write(TABLE) {
        execSQL("delete from wishes where kind = ? and target = ? and at = ?", row.key())
    }

    private fun WishRow.key() = arrayOf<Any>(kind, target, at)

    private companion object {
        const val TABLE = "wishes"
    }
}

internal fun Boolean.asInt(): Int = if (this) 1 else 0
