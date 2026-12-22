package dev.tribe.app.shell

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import dev.tribe.app.OffMain
import dev.tribe.app.net.Login
import dev.tribe.app.net.Vault
import java.io.File
import java.security.KeyStore
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import kotlinx.coroutines.withContext

/** The sealed record of this phone as the place where a login is kept. */
internal class PhoneVault(private val context: Context) : Vault {
    private val disk = OffMain.lanes(1)

    override suspend fun read(): Login? = withContext(disk) { PhoneStore.read(context)?.login }

    override suspend fun write(login: Login?) {
        withContext(disk) {
            PhoneStore.update(context) { if (login == null) it.signOut() else it.personal(login) }
        }
    }
}

/**
 * One small file, sealed with a key of Android's key store. A key that is lost or a file that is damaged holds nobody: the
 * app is signed out and everything free goes on. The next change writes a fresh record. Never on the main thread.
 */
internal object PhoneStore {
    private const val PROVIDER = "AndroidKeyStore"
    private const val ALIAS = "tribe.phone.v1"

    /** Null when there is no record that can be read. */
    @Synchronized
    fun read(context: Context): PhoneRecord? = try {
        val key = keys().getKey(ALIAS, null) as? SecretKey
        key?.let { PhoneRecord.open(bytes(file(context)), it) }
    } catch (_: Exception) {
        // The key store of some phones throws what its papers do not name, so every fault means the same here.
        null
    }

    @Synchronized
    fun update(context: Context, change: (PhoneRecord) -> PhoneRecord): PhoneRecord {
        val current = read(context)
        val next = change(current ?: PhoneRecord.create())
        if (next !== current) write(file(context), next.seal(if (current == null) freshKey() else key()))
        return next
    }

    private fun file(context: Context) = AtomicFile(File(context.noBackupFilesDir, "phone"))

    private fun keys() = KeyStore.getInstance(PROVIDER).apply { load(null) }

    private fun key(): SecretKey = keys().getKey(ALIAS, null) as SecretKey

    private fun freshKey(): SecretKey {
        val purposes = KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        val spec = KeyGenParameterSpec.Builder(ALIAS, purposes)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER).run {
            init(spec)
            generateKey()
        }
    }

    private fun bytes(file: AtomicFile) = file.openRead().use(PhoneRecord::readBounded)

    private fun write(file: AtomicFile, encrypted: ByteArray) {
        val stream = file.startWrite()
        try {
            stream.write(encrypted)
            file.finishWrite(stream)
        } catch (failure: Exception) {
            file.failWrite(stream)
            throw failure
        }
        check(bytes(file).contentEquals(encrypted))
    }
}
