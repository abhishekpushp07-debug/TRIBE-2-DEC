package dev.tribe.app.shell

import dev.tribe.app.displayOption
import dev.tribe.app.net.Login
import java.io.EOFException
import java.io.RandomAccessFile
import javax.crypto.KeyGenerator
import kotlinx.coroutines.CancellationException
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class StartupTest {
    @get:Rule val folder = TemporaryFolder()

    @Test
    fun rejectInvalidLengthsBeforeReadingAndKeepAnOrdinaryRecord() {
        val file = folder.newFile()
        val key = KeyGenerator.getInstance("AES").generateKey()
        val encrypted = PhoneRecord.create().seal(key)
        file.writeBytes(encrypted)
        assertArrayEquals(encrypted, file.inputStream().use(PhoneRecord::readBounded))
        for (bytes in listOf(0L, 4L, 256L * 1024 + 1)) {
            RandomAccessFile(file, "rw").use { it.setLength(bytes) }
            assertThrows(IllegalArgumentException::class.java) {
                file.inputStream().use(PhoneRecord::readBounded)
            }
        }
    }

    @Test
    fun incompleteRecordsNeverBecomeAnEmptyInstallation() {
        val bytes = ByteArray(100)
        assertThrows(EOFException::class.java) { PhoneRecord.readBounded(bytes.inputStream(), 101L) }
        assertThrows(IllegalArgumentException::class.java) {
            PhoneRecord.readBounded(bytes.inputStream(), 99L)
        }
        assertThrows(IllegalArgumentException::class.java) {
            PhoneRecord.readBounded(bytes.inputStream(), Long.MAX_VALUE)
        }
    }

    @Test
    fun noOversizedReplacementCanBeSealed() {
        val key = KeyGenerator.getInstance("AES").generateKey()
        var record = PhoneRecord.create()
        repeat(5) { record = record.personal(Login("one", "sample", it.toString() + "x".repeat(54_000))) }
        assertThrows(IllegalArgumentException::class.java) { record.seal(key) }
    }

    @Test
    fun displayFailureFallsBackWhileCancellationPropagates() {
        assertEquals("hi", displayOption { "hi" })
        assertNull(displayOption<String> { throw SecurityException() })
        assertNull(displayOption<Boolean> { throw IllegalStateException() })
        assertThrows(CancellationException::class.java) {
            displayOption<Boolean> { throw CancellationException() }
        }
    }
}
