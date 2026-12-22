package dev.tribe.app.watch

import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import androidx.core.database.sqlite.transaction
import dev.tribe.app.OffMain
import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext

/**
 * The tables of one folder, as the steps that lead to them: each is one statement, and its number is the version. Steps are
 * only added, never changed, because phones have done the old ones.
 */
internal class Tables(val folder: String, vararg val steps: String)

/**
 * Everything that one viewer did on this phone, in one file: places, watch records, wishes, typed text, settings and what
 * else a folder brings in its [Tables]. It runs away from the main thread, one call at a time; signing out deletes it.
 */
internal class ViewerDb(
    context: Context,
    private val file: File,
    private val tables: List<Tables>,
) : SQLiteOpenHelper(context, file.path, null, 1) {
    private val thread = OffMain.lanes(1)
    private var gone = false

    /** How often each table was written in this process. */
    private val changes = MutableStateFlow(emptyMap<String, Int>())

    init {
        setWriteAheadLoggingEnabled(true)
    }

    override fun onCreate(db: SQLiteDatabase) =
        db.execSQL("create table parts (folder text primary key, version int not null)")

    /** The file as a whole has no version: each folder has its own in `parts`. */
    override fun onUpgrade(db: SQLiteDatabase, from: Int, to: Int) = Unit

    /** Brings every folder to its last step; all of them or, after a failure, none. */
    override fun onOpen(db: SQLiteDatabase) = db.transaction {
        val done = all("select folder, version from parts") { it.getString(0) to it.getInt(1) }.toMap()
        for (part in tables) {
            val next = part.steps.drop(done[part.folder] ?: 0)
            if (next.isEmpty()) continue
            next.forEach(::execSQL)
            execSQL("insert or replace into parts values (?, ?)", arrayOf<Any>(part.folder, part.steps.size))
        }
    }

    /** A question that comes after the viewer has left this phone ends its caller. */
    suspend fun <T> read(block: SQLiteDatabase.() -> T): T = withContext(thread) {
        if (gone) throw CancellationException("this viewer has left the phone")
        readableDatabase.block()
    }

    /** Tells everybody who watches [table]. */
    suspend fun write(table: String, block: SQLiteDatabase.() -> Unit) {
        withContext(thread) { if (!gone) writableDatabase.block() }
        changes.update { it + (table to (it[table] ?: 0) + 1) }
    }

    /** What [block] reads now, and again after each change of [table]. */
    fun <T> watch(table: String, block: SQLiteDatabase.() -> T): Flow<T> =
        changes.map { it[table] }.distinctUntilChanged().map { read(block) }.distinctUntilChanged()

    /** For good: a late write does not bring the file back. */
    suspend fun delete(): Unit = withContext(thread) {
        gone = true
        close()
        SQLiteDatabase.deleteDatabase(file)
    }
}

/** Every row of a question as [one] makes it. */
internal fun <T> SQLiteDatabase.all(question: String, vararg values: String, one: (Cursor) -> T): List<T> =
    rawQuery(question, values).use { rows -> List(rows.count) { rows.moveToPosition(it).let { one(rows) } } }

internal fun Cursor.text(index: Int): String? = if (isNull(index)) null else getString(index)

internal fun Cursor.whole(index: Int): Long? = if (isNull(index)) null else getLong(index)
