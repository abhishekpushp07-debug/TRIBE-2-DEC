package dev.tribe.app.shell

import java.security.GeneralSecurityException
import javax.crypto.KeyGenerator
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class PhoneRecordTest {
    private val key = KeyGenerator.getInstance("AES").generateKey()

    @Test
    fun createsAnIndependentDeviceAndRestoresIt() {
        val first = PhoneRecord.create()
        val second = PhoneRecord.create()
        assertEquals(32, first.device.size)
        assertFalse(first.device.contentEquals(second.device))
        val restored = PhoneRecord.open(first.seal(key), key)
        assertArrayEquals(first.device, restored.device)
        assertTrue(restored.numbers.isEmpty())
        assertNull(restored.personalToken)
    }

    @Test
    fun ordinarySignOutKeepsTheBindingAndDropsTheLogin() {
        val record = PhoneRecord.create().personal("number-A", "sample-A").signOut()
            .personal("number-B", "sample-B")
        val restored = PhoneRecord.open(record.seal(key), key)
        assertEquals("sample-B", restored.personalToken)
        val signedOut = PhoneRecord.open(restored.signOut().seal(key), key)
        assertNull(signedOut.personalToken)
        assertEquals(setOf("number-A", "number-B"), signedOut.numbers)
        assertEquals(setOf("number-B"), signedOut.unbind("number-A").numbers)
    }

    @Test
    fun losingAnotherBindingKeepsTheActiveLogin() {
        val record = PhoneRecord.create().personal("number-A", "sample-A")
            .personal("number-B", "sample-B")
        val restored = PhoneRecord.open(record.seal(key), key)
        assertTrue(restored.unbind("unknown").personalToken == "sample-B")
        val remaining = restored.unbind("number-A")
        assertTrue(remaining.personalToken == "sample-B")
        assertEquals(setOf("number-B"), remaining.numbers)
        assertNull(remaining.unbind("number-B").personalToken)
    }

    @Test
    fun everySaveIsFreshAndTheRecordDoesNotLogItsContents() {
        val record = PhoneRecord.create().personal("number-A", "sample-A")
        val saved = record.seal(key)
        assertFalse(saved.contentEquals(record.seal(key)))
        for (marker in listOf("number-A", "sample-A")) {
            assertFalse(saved.decodeToString().contains(marker))
            assertFalse(record.toString().contains(marker))
        }
    }

    @Test
    fun unreadableStorageNeverProducesAPartialLogin() {
        val saved = PhoneRecord.create().personal("number-A", "sample-A").seal(key)
        val different = KeyGenerator.getInstance("AES").generateKey()
        assertThrows(GeneralSecurityException::class.java) { PhoneRecord.open(saved, different) }
        assertThrows(IllegalArgumentException::class.java) { PhoneRecord.open(byteArrayOf(), key) }
        saved[saved.lastIndex] = saved.last().inc()
        assertThrows(GeneralSecurityException::class.java) { PhoneRecord.open(saved, key) }
    }
}
