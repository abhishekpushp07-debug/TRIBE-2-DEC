package dev.tribe.app.shell

import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.FileInputStream
import java.io.InputStream
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Installation state only. A shared-phone login never becomes a field here. */
internal class PhoneRecord private constructor(
    private val secret: ByteArray,
    val numbers: Set<String>,
    private val login: Login?,
) {
    private class Login(val number: String, val token: String)

    val personalToken: String? get() = login?.token
    val device: ByteArray get() = secret.copyOf()

    fun personal(number: String, token: String): PhoneRecord {
        require(number.isNotBlank() && token.isNotBlank())
        return PhoneRecord(secret, numbers + number, Login(number, token))
    }

    fun signOut(): PhoneRecord = if (login == null) this else PhoneRecord(secret, numbers, null)

    fun unbind(number: String): PhoneRecord {
        if (number !in numbers) return this
        return PhoneRecord(secret, numbers - number, login?.takeUnless { it.number == number })
    }

    fun seal(key: SecretKey): ByteArray {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key)
        check(cipher.iv.size == IV_BYTES)
        val bytes = ByteArrayOutputStream()
        DataOutputStream(bytes).use { out ->
            out.writeByte(VERSION)
            out.write(secret)
            out.writeBoolean(login != null)
            if (login != null) {
                out.writeUTF(login.number)
                out.writeUTF(login.token)
            }
            numbers.forEach(out::writeUTF)
        }
        require(bytes.size() <= MAX_BYTES - IV_BYTES - TAG_BITS / 8)
        return cipher.iv + cipher.doFinal(bytes.toByteArray())
    }

    companion object {
        private const val MAX_BYTES = 256 * 1024
        private const val VERSION = 1
        private const val DEVICE_BYTES = 32
        private const val IV_BYTES = 12
        private const val TAG_BITS = 128
        private const val TRANSFORMATION = "AES/GCM/NoPadding"

        fun readBounded(input: FileInputStream): ByteArray = readBounded(input, input.channel.size())

        internal fun readBounded(input: InputStream, size: Long): ByteArray {
            val minimum = IV_BYTES + TAG_BITS / 8 + DEVICE_BYTES + 2L
            require(size in minimum..MAX_BYTES.toLong())
            val bytes = ByteArray(size.toInt())
            DataInputStream(input).readFully(bytes)
            require(input.read() == -1)
            return bytes
        }

        fun create(): PhoneRecord =
            PhoneRecord(ByteArray(DEVICE_BYTES).also(SecureRandom()::nextBytes), emptySet(), null)

        fun open(saved: ByteArray, key: SecretKey): PhoneRecord {
            require(saved.size > IV_BYTES + TAG_BITS / 8)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG_BITS, saved, 0, IV_BYTES))
            val bytes = cipher.doFinal(saved, IV_BYTES, saved.size - IV_BYTES)
            return DataInputStream(bytes.inputStream()).use { input ->
                require(input.readUnsignedByte() == VERSION)
                val secret = ByteArray(DEVICE_BYTES).also(input::readFully)
                val login = if (input.readBoolean()) Login(input.readUTF(), input.readUTF()) else null
                val numbers = buildSet {
                    while (input.available() > 0) add(input.readUTF())
                }
                require(login == null || (login.number in numbers && login.token.isNotBlank()))
                PhoneRecord(secret, numbers, login)
            }
        }
    }
}
