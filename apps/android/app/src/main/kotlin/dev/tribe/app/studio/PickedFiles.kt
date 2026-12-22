package dev.tribe.app.studio

import android.content.ContentResolver
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import dev.tribe.app.watch.whole
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Name and size of what the creator picked. The right to read a file is kept, so that its upload outlives this page. */
internal suspend fun ContentResolver.picked(files: List<Uri>): List<Picked> =
    withContext(Dispatchers.IO) { files.map(::picked) }

private fun ContentResolver.picked(file: Uri): Picked {
    val plain = Picked(file.toString(), file.lastPathSegment.orEmpty(), null)
    try {
        takePersistableUriPermission(file, Intent.FLAG_GRANT_READ_URI_PERMISSION)
    } catch (_: SecurityException) {
        // This place gives the file only as long as the app lives.
    }
    val asked = arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
    return try {
        query(file, asked, null, null, null)?.use { row ->
            if (row.moveToFirst()) Picked(plain.uri, row.getString(0) ?: plain.name, row.whole(1)) else null
        } ?: plain
    } catch (_: SecurityException) {
        plain
    }
}
