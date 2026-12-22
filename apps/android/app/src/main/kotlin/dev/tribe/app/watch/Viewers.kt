package dev.tribe.app.watch

import android.content.Context
import java.io.File
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow

/** What one viewer did on this phone. */
internal class Viewer(val name: String, val db: ViewerDb) {
    val places = Places(db)
    val records = Records(db)
    val wishes = WishRows(db)
    val drafts = Drafts(db)
    val settings = Settings(db)
    val finished = Finished(db)
}

/**
 * The viewer of now, each with a file of his own; somebody who is not signed in has one too. [settle] finds out who it is:
 * whoever asks waits for that, and the page does not.
 */
internal class Viewers(
    private val context: Context,
    private val tables: List<Tables>,
    private val settle: suspend () -> Unit,
) {
    private val current = MutableStateFlow<Viewer?>(null)

    suspend fun now(): Viewer {
        settle()
        return current.filterNotNull().first()
    }

    /** Follows the person: another viewer means other rows, without a new page. */
    @OptIn(ExperimentalCoroutinesApi::class)
    fun <T> watch(rows: (Viewer) -> Flow<T>): Flow<T> = flow {
        settle()
        emitAll(current.filterNotNull().flatMapLatest(rows))
    }

    /** Null is the guest of this phone. */
    fun enter(account: String?) {
        val name = account?.filter { it.isLetterOrDigit() || it == '-' } ?: "guest"
        current.value = Viewer(name, ViewerDb(context, File(context.noBackupFilesDir, "viewer-$name.db"), tables))
    }

    /** Deletes everything that the viewer of now did on this phone. */
    suspend fun forget() {
        current.value?.db?.delete()
    }
}
