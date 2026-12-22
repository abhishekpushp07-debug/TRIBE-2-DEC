package dev.tribe.app.shell

import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.nio.file.StandardCopyOption.REPLACE_EXISTING
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Bounded, evictable public summaries. Only fixed landing IDs reach the filesystem. */
internal class QueryFiles(
    private val directory: File,
    private val version: Int = 1,
    private val key: () -> SecretKey,
) {
    private fun path(landing: Landing) = File(directory, "summary-" + landing.id).toPath()

    fun remove(landing: Landing) {
        Files.deleteIfExists(path(landing))
    }

    /** Try every slot even if cleanup fails for one. Never trust remnants on failure. */
    fun clear(): Boolean {
        var clean = true
        for (landing in Landing.entries) if (!evict(landing)) clean = false
        return clean
    }

    fun evict(landing: Landing): Boolean {
        val target = path(landing)
        var clean = true
        for (entry in listOf(target, target.resolveSibling(target.fileName.toString() + ".tmp"))) {
            try {
                Files.deleteIfExists(entry)
            } catch (_: IOException) {
                clean = false
            } catch (_: SecurityException) {
                clean = false
            }
        }
        return clean
    }

    fun save(tag: SessionRoutes.Session, landing: Landing, text: String, expires: Long) {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        check(cipher.iv.size == IV_BYTES)
        val buffer = ByteArrayOutputStream()
        DataOutputStream(buffer).use { out ->
            out.writeInt(version)
            out.writeUTF(tag.accountId)
            out.writeLong(tag.generation)
            out.writeUTF(tag.activation)
            out.writeUTF(landing.id)
            out.writeLong(expires)
            out.writeUTF(text)
        }
        val bytes = cipher.iv + cipher.doFinal(buffer.toByteArray())
        val target = path(landing)
        val temp = target.resolveSibling(target.fileName.toString() + ".tmp")
        try {
            Files.write(temp, bytes)
            Files.move(temp, target, ATOMIC_MOVE, REPLACE_EXISTING)
        } finally {
            Files.deleteIfExists(temp)
        }
    }

    class Summary(val text: String, val expires: Long)

    fun read(tag: SessionRoutes.Session, landing: Landing, nowMillis: () -> Long): Summary? {
        val source = path(landing)
        if (!Files.exists(source)) return null
        if (Files.size(source) in 29L..8192L) {
            val entry = decode(Files.readAllBytes(source), tag, landing)
            if (entry != null && nowMillis() < entry.expires) return entry
        }
        remove(landing)
        return null
    }

    private fun decode(bytes: ByteArray, tag: SessionRoutes.Session, landing: Landing): Summary? {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, IV_BYTES))
        val plain = cipher.doFinal(bytes, IV_BYTES, bytes.size - IV_BYTES)
        return DataInputStream(plain.inputStream()).use { input ->
            if (input.readInt() != version || input.readUTF() != tag.accountId) return null
            if (input.readLong() != tag.generation || input.readUTF() != tag.activation) return null
            if (input.readUTF() != landing.id) return null
            val expires = input.readLong()
            Summary(input.readUTF(), expires).takeIf { input.available() == 0 }
        }
    }

    private companion object {
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val IV_BYTES = 12
    }
}
