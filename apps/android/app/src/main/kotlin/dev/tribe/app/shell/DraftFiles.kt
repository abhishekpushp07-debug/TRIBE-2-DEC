package dev.tribe.app.shell

import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.CharBuffer
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.nio.file.StandardCopyOption.REPLACE_EXISTING
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Called only under DraftStore's IO lock. Each file holds both the text and its PUT. */
internal class DraftFiles(
    private val directory: File,
    private val forgetKey: () -> Unit,
    private val key: (create: Boolean) -> SecretKey,
) {
    fun write(tag: SessionRoutes.Session, draft: Draft) {
        val header = ByteArrayOutputStream()
        DataOutputStream(header).use { out ->
            out.writeInt(VERSION)
            out.writeUTF(tag.accountId)
            out.writeLong(tag.generation)
            out.writeUTF(tag.activation)
            out.writeUTF(draft.id.toString())
            out.writeUTF(draft.ifMatch)
            out.writeUTF(draft.operation?.toString().orEmpty())
        }
        val budget = MAX_RECORD_BYTES - header.size()
        require(draft.body.length <= budget)
        // A UTF-16 unit takes at most three UTF-8 bytes. A valid pair takes four together.
        val capacity = header.size() + minOf(budget, draft.body.length * 3)
        val plain = ByteBuffer.allocate(capacity)
        plain.put(header.toByteArray())
        val encoded = Charsets.UTF_8.newEncoder().encode(CharBuffer.wrap(draft.body), plain, true)
        require(encoded.isUnderflow) // Neither a partial character nor a truncated body can be saved.

        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key(true))
        check(cipher.iv.size == IV_BYTES)
        val encrypted = cipher.doFinal(plain.array(), 0, plain.position())
        val dir = Files.createDirectories(directory.toPath())
        val target = dir.resolve(draft.id.toString())
        val temporary = dir.resolve("pending.tmp")
        try {
            FileOutputStream(temporary.toFile()).use { file ->
                file.write(cipher.iv)
                file.write(encrypted)
                file.fd.sync()
            }
            Files.move(temporary, target, ATOMIC_MOVE, REPLACE_EXISTING)
        } finally {
            Files.deleteIfExists(temporary)
        }
    }

    fun readAll(tag: SessionRoutes.Session): List<Draft> {
        if (!directory.exists()) return emptyList()
        Files.deleteIfExists(directory.toPath().resolve("pending.tmp"))
        val entries = directory.listFiles() ?: throw IOException()
        return entries.map { entry ->
            require(entry.length() in (IV_BYTES + 16L)..(MAX_RECORD_BYTES + IV_BYTES + 16L))
            val bytes = entry.readBytes()
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, key(false), GCMParameterSpec(128, bytes, 0, IV_BYTES))
            val plain = cipher.doFinal(bytes, IV_BYTES, bytes.size - IV_BYTES)
            DataInputStream(plain.inputStream()).use { input ->
                require(input.readInt() == VERSION && input.readUTF() == tag.accountId)
                require(input.readLong() == tag.generation && input.readUTF() == tag.activation)
                val id = UUID.fromString(input.readUTF())
                require(id.toString() == entry.name)
                val match = input.readUTF()
                val operation = input.readUTF().takeIf { it.isNotEmpty() }?.let(UUID::fromString)
                Draft(id, input.readBytes().decodeToString(throwOnInvalidSequence = true), match, operation)
            }
        }
    }

    fun discard(id: UUID) {
        Files.deleteIfExists(directory.toPath().resolve(id.toString()))
    }

    /** One failed operation forces memory-only mode. Both failing blocks activation. */
    fun clear(): Boolean {
        val keyGone = try {
            forgetKey()
            true
        } catch (_: Exception) {
            false
        }
        val filesGone = try {
            removeFiles()
        } catch (_: SecurityException) {
            false
        }
        if (!keyGone && !filesGone) throw IOException()
        return keyGone && filesGone
    }

    private fun removeFiles(): Boolean {
        if (!directory.exists()) return true
        val entries = directory.listFiles() ?: return false
        var clean = true
        for (entry in entries) if (!entry.delete()) clean = false
        return clean
    }

    private companion object {
        const val VERSION = 1
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val IV_BYTES = 12
        const val MAX_RECORD_BYTES = 1024 * 1024
    }
}
