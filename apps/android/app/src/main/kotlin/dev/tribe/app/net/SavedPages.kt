package dev.tribe.app.net

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.IOException
import java.time.Instant

/** One public answer as it lies on the phone. [tag] is the server's name for this version, [asOf] its own time. */
internal class SavedPage(val tag: String?, val asOf: Instant, lifeSeconds: Long, val body: ByteArray) {
    val until: Instant = asOf.plusSeconds(lifeSeconds)
}

/** Answers that this phone keeps in one [folder]: the last ones in memory, all of them as files, 20 MB together. */
internal class SavedPages(folder: () -> File) {
    private val files = KeptFiles(folder, FILES)
    private val recent = object : LinkedHashMap<String, SavedPage>(16, 0.75f, true) {
        override fun removeEldestEntry(eldest: Map.Entry<String, SavedPage>?): Boolean =
            values.sumOf { it.body.size } > MEMORY
    }

    suspend fun read(path: String): SavedPage? {
        synchronized(recent) { recent[path] }?.let { return it }
        val page = files.read(path)?.let(::open) ?: return null
        synchronized(recent) { recent[path] = page }
        return page
    }

    suspend fun keep(path: String, page: SavedPage) {
        synchronized(recent) { recent[path] = page }
        files.write(path, seal(page))
    }

    suspend fun drop(path: String) {
        synchronized(recent) { recent.remove(path) }
        files.drop(path)
    }

    suspend fun clear() {
        synchronized(recent) { recent.clear() }
        files.clear()
    }

    private companion object {
        const val FILES = 20L * 1024 * 1024
        const val MEMORY = 1024 * 1024
        const val VERSION = 1
    }

    private fun seal(page: SavedPage): ByteArray {
        val all = ByteArrayOutputStream(page.body.size + 64)
        DataOutputStream(all).use { out ->
            out.writeByte(VERSION)
            out.writeUTF(page.tag.orEmpty())
            out.writeLong(page.asOf.toEpochMilli())
            out.writeLong(page.until.epochSecond - page.asOf.epochSecond)
            out.write(page.body)
        }
        return all.toByteArray()
    }

    private fun open(bytes: ByteArray): SavedPage? = try {
        DataInputStream(ByteArrayInputStream(bytes)).use { input ->
            if (input.readUnsignedByte() != VERSION) return null
            val tag = input.readUTF().ifEmpty { null }
            SavedPage(tag, Instant.ofEpochMilli(input.readLong()), input.readLong(), input.readBytes())
        }
    } catch (_: IOException) {
        null
    }
}
