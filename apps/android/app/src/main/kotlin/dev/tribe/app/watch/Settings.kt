package dev.tribe.app.watch

import kotlinx.coroutines.flow.Flow

/** The table `settings`: what a viewer has chosen once, each under a name, for example how the video fills the page. */
internal class Settings(private val db: ViewerDb) {
    suspend fun keep(name: String, value: String) = db.write(TABLE) {
        execSQL("insert or replace into settings values (?, ?)", arrayOf(name, value))
    }

    suspend fun read(name: String): String? = db.read { value(name) }

    fun watch(name: String): Flow<String?> = db.watch(TABLE) { value(name) }

    private fun android.database.sqlite.SQLiteDatabase.value(name: String): String? =
        all("select value from settings where name = ?", name) { it.getString(0) }.firstOrNull()

    private companion object {
        const val TABLE = "settings"
    }
}
