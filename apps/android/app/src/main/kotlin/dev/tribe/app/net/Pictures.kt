package dev.tribe.app.net

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import dev.tribe.app.OffMain
import dev.tribe.app.Picture
import java.io.File
import java.io.IOException
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext

/**
 * The pictures of the edge: asked for in the stored width that fits, decoded to the drawn width away from the main
 * thread, kept in an eighth of the memory and as files. A picture that fails is null; the page draws the title instead.
 */
internal class Pictures(private val http: Http, folder: () -> File) {
    private val files = KeptFiles(folder, FILES)
    private val lines = Semaphore(LINES)
    private val decoding = OffMain.lanes(2)
    private val memory = object : LruCache<String, Bitmap>((Runtime.getRuntime().maxMemory() / 8).toInt()) {
        override fun sizeOf(key: String, value: Bitmap): Int = value.allocationByteCount
    }

    /** The picture when it is in memory: for the very first frame of a page. */
    fun here(picture: Picture, width: Int): Bitmap? = memory[key(picture, width)]

    suspend fun load(picture: Picture, width: Int): Bitmap? = here(picture, width) ?: lines.withPermit {
        val name = "${storedWidth(picture.widths, width)}.jpg"
        val address = picture.address.base + name
        val bytes = files.read(address) ?: fetch(picture, name)?.also { files.write(address, it) } ?: return null
        val drawn = withContext(decoding) { decoded(bytes, width) }
        if (drawn == null) files.drop(address) else memory.put(key(picture, width), drawn)
        drawn
    }

    /** Android asks for memory: the files stay. */
    fun forget() = memory.evictAll()

    /** Somebody signs out: a picture's address tells which drama it belongs to. */
    suspend fun clear() {
        forget()
        files.clear()
    }

    private suspend fun fetch(picture: Picture, name: String): ByteArray? {
        for (address in listOfNotNull(picture.address, picture.address.spare)) {
            try {
                val reply = http.send(HttpRequest(address.file(name), limitMs = WAIT_MS))
                if (reply.status == 200) return reply.body
            } catch (_: IOException) {
                continue
            }
        }
        return null
    }

    private fun key(picture: Picture, width: Int) = "$width ${picture.address.base}"

    private companion object {
        const val FILES = 60L * 1024 * 1024
        const val LINES = 4
        const val WAIT_MS = 10_000L
    }
}

/** The smallest stored width that is enlarged at most 1.2 times, else the largest there is. */
internal fun storedWidth(stored: List<Int>, drawn: Int): Int =
    stored.sorted().firstOrNull { drawn <= it * 1.2 } ?: stored.max()

private fun decoded(bytes: ByteArray, width: Int): Bitmap? {
    val file = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, file)
    if (file.outWidth <= 0) return null
    // Whole steps while reading, the rest while drawing into the bitmap: no full-size picture ever stands in memory.
    val steps = Integer.highestOneBit((file.outWidth / width).coerceAtLeast(1))
    val options = BitmapFactory.Options().apply {
        inSampleSize = steps
        inDensity = file.outWidth
        inTargetDensity = width.coerceAtMost(file.outWidth) * steps
    }
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
}
