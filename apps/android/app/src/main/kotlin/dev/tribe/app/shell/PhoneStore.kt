package dev.tribe.app.shell

import android.content.Context
import android.os.Looper
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.io.FileNotFoundException
import java.security.KeyStore
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

/** One writer per app process. Invoke on an IO dispatcher, never during composition. */
internal object PhoneStore {
    private const val PROVIDER = "AndroidKeyStore"
    private const val DRAFT_ALIAS = "tribe.drafts.v1"
    private const val ALIAS = "tribe.phone.v1"

    @Synchronized
    fun update(context: Context, change: (PhoneRecord) -> PhoneRecord = { it }): PhoneRecord {
        check(Looper.myLooper() != Looper.getMainLooper())
        val file = AtomicFile(File(context.noBackupFilesDir, "phone"))
        val saved = try {
            read(file)
        } catch (missing: FileNotFoundException) {
            if (file.baseFile.exists()) throw missing
            null
        }
        val key = key(create = saved == null)
        val current = if (saved == null) PhoneRecord.create() else PhoneRecord.open(saved, key)
        val next = change(current)
        if (saved == null || next !== current) write(file, next.seal(key))
        return next
    }

    fun draftFiles(context: Context) = DraftFiles(
        File(context.noBackupFilesDir, "drafts"),
        forgetKey = { KeyStore.getInstance(PROVIDER).apply { load(null) }.deleteEntry(DRAFT_ALIAS) },
    ) { create -> key(create, DRAFT_ALIAS) }

    fun queryFiles(context: Context): QueryFiles {
        val directory = context.cacheDir
        return QueryFiles(directory) { key(create = true, alias = "tribe.queries.v1") }
    }

    @Synchronized
    private fun key(create: Boolean, alias: String = ALIAS): SecretKey {
        val store = KeyStore.getInstance(PROVIDER).apply { load(null) }
        val existing = store.getKey(alias, null)
        if (existing is SecretKey) return existing
        check(create && existing == null)
        val purposes = KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        val spec = KeyGenParameterSpec.Builder(alias, purposes)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER).run {
            init(spec)
            generateKey()
        }
    }

    private fun read(file: AtomicFile) = file.openRead().use(PhoneRecord::readBounded)

    private fun write(file: AtomicFile, encrypted: ByteArray) {
        val stream = file.startWrite()
        try {
            stream.write(encrypted)
            file.finishWrite(stream)
        } catch (failure: Exception) {
            file.failWrite(stream)
            throw failure
        }
        check(read(file).contentEquals(encrypted))
    }
}
