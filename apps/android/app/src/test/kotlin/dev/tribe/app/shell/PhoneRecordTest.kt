package dev.tribe.app.shell

import dev.tribe.app.net.Login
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

    private fun login(name: String) = Login("account-$name", "sample-$name", "number-$name")

    @Test
    fun createsAnIndependentDeviceAndRestoresIt() {
        val first = PhoneRecord.create()
        val second = PhoneRecord.create()
        assertEquals(32, first.device.size)
        assertFalse(first.device.contentEquals(second.device))
        val restored = PhoneRecord.open(first.seal(key), key)
        assertArrayEquals(first.device, restored.device)
        assertTrue(restored.numbers.isEmpty())
        assertNull(restored.login?.token)
    }

    @Test
    fun ordinarySignOutKeepsTheBindingAndDropsTheLogin() {
        val record = PhoneRecord.create().personal(login("A")).signOut()
            .personal(login("B"))
        val restored = PhoneRecord.open(record.seal(key), key)
        assertEquals("sample-B", restored.login?.token)
        val signedOut = PhoneRecord.open(restored.signOut().seal(key), key)
        assertNull(signedOut.login?.token)
        assertEquals(setOf("number-A", "number-B"), signedOut.numbers)
        assertEquals(setOf("number-B"), signedOut.unbind("number-A").numbers)
    }

    @Test
    fun losingAnotherBindingKeepsTheActiveLogin() {
        val record = PhoneRecord.create().personal(login("A"))
            .personal(login("B"))
        val restored = PhoneRecord.open(record.seal(key), key)
        assertTrue(restored.unbind("unknown").login?.token == "sample-B")
        val remaining = restored.unbind("number-A")
        assertTrue(remaining.login?.token == "sample-B")
        assertEquals(setOf("number-B"), remaining.numbers)
        assertNull(remaining.unbind("number-B").login)
    }

    @Test
    fun everySaveIsFreshAndTheRecordDoesNotLogItsContents() {
        val record = PhoneRecord.create().personal(login("A"))
        val saved = record.seal(key)
        assertFalse(saved.contentEquals(record.seal(key)))
        for (marker in listOf("number-A", "sample-A", "account-A")) {
            assertFalse(saved.decodeToString().contains(marker))
            assertFalse(record.toString().contains(marker))
        }
    }

    @Test
    fun unreadableStorageNeverProducesAPartialLogin() {
        val saved = PhoneRecord.create().personal(login("A")).seal(key)
        val different = KeyGenerator.getInstance("AES").generateKey()
        assertThrows(GeneralSecurityException::class.java) { PhoneRecord.open(saved, different) }
        assertThrows(IllegalArgumentException::class.java) { PhoneRecord.open(byteArrayOf(), key) }
        saved[saved.lastIndex] = saved.last().inc()
        assertThrows(GeneralSecurityException::class.java) { PhoneRecord.open(saved, key) }
    }
}
