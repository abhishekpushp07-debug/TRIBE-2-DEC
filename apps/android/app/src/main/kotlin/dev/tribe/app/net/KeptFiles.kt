package dev.tribe.app.net

import java.io.File
import java.io.IOException
import java.security.MessageDigest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Files in a folder that Android may empty at any time: at most [mostBytes] together, the ones not used for longest go
 * first. A name can be anything, for example an address. A disk that fails only means that nothing is kept.
 */
internal class KeptFiles(private val folder: () -> File, private val mostBytes: Long) {
    private val disk = Dispatchers.IO.limitedParallelism(2)
    private val home by lazy { folder().apply(File::mkdirs) }

    suspend fun read(name: String): ByteArray? = withContext(disk) {
        val file = file(name)
        try {
            file.readBytes().also { file.setLastModified(System.currentTimeMillis()) }
        } catch (_: IOException) {
            null
        }
    }

    /** All of it or nothing: a killed app never leaves half a file under this name. */
    suspend fun write(name: String, bytes: ByteArray): Unit = withContext(disk) {
        val half = File(home, "${key(name)}.${System.nanoTime()}")
        try {
            half.writeBytes(bytes)
            if (!half.renameTo(file(name))) half.delete()
            trim()
        } catch (_: IOException) {
            half.delete()
        }
    }

    suspend fun drop(name: String): Unit = withContext(disk) { file(name).delete() }

    suspend fun clear(): Unit = withContext(disk) { home.listFiles().orEmpty().forEach(File::delete) }

    private fun file(name: String) = File(home, key(name))

    private fun trim() {
        val files = home.listFiles().orEmpty().sortedByDescending(File::lastModified)
        var kept = 0L
        for (file in files) {
            kept += file.length()
            if (kept > mostBytes) file.delete()
        }
    }
}

private fun key(name: String): String =
    MessageDigest.getInstance("SHA-256").digest(name.encodeToByteArray()).joinToString("") { "%02x".format(it) }
