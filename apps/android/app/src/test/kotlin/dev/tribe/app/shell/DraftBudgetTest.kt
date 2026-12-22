package dev.tribe.app.shell

import java.util.UUID
import javax.crypto.KeyGenerator
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class DraftBudgetTest {
    @get:Rule val folder = TemporaryFolder()
    private var writes = 0
    private val key = KeyGenerator.getInstance("AES").generateKey()
    private val files by lazy {
        DraftFiles(folder.root, forgetKey = {}) { create ->
            if (create) writes++
            key
        }
    }
    private val session = SessionRoutes.Session("writer", 1L, personal = true)
    private val store by lazy { DraftStore(files) { session } }
    private val id = UUID.randomUUID()

    private suspend fun save(text: String) = store.save(session, id, text, "v1", enqueue = true)

    @Test
    fun exactRecordReloadsAndOneMoreByteRetiresOnlyTheOldOperation() = runBlocking {
        assertEquals(Saved.DISK, save(""))
        val file = folder.root.listFiles().orEmpty().single()
        val maxFile = 1024 * 1024 + 12 + 16 // one MiB plus IV and GCM tag
        val prefix = "नया विचार 🌱"
        val size = maxFile - file.length().toInt() - prefix.encodeToByteArray().size
        val exact = prefix + "क".repeat(size / 3) + "x".repeat(size % 3)
        assertEquals(Saved.DISK, save(exact))
        assertEquals(maxFile.toLong(), file.length())
        val old = store.pending(session).single()
        val reload = DraftStore(files) { session }
        assertTrue(reload.restore(session))
        val recovered = reload.pending(session).single()
        assertTrue(recovered.body == exact)
        assertEquals(old.operation, recovered.operation)

        val revised = exact + "!"
        assertEquals(Saved.MEMORY, save(revised))
        assertEquals(2, writes)
        val next = store.pending(session).single()
        assertTrue(next.body == revised)
        assertNotEquals(old.operation, next.operation)
        assertEquals(old.ifMatch, next.ifMatch)
        assertFalse(file.exists())
        assertFalse(DraftStore(files) { session }.restore(session))
    }

    @Test
    fun enormousCharacterCountDoesNotNeedAKey() = runBlocking {
        val text = "a".repeat(1024 * 1024 + 1)
        assertEquals(Saved.MEMORY, save(text))
        assertEquals(0, writes)
        assertTrue(store.pending(session).single().body == text)
        assertTrue(folder.root.listFiles().orEmpty().isEmpty())
    }

    @Test
    fun anIncompletePairIsNeverReplacedWithDifferentText() = runBlocking {
        val text = "x\uD83C"
        assertEquals(Saved.MEMORY, save(text))
        assertEquals(0, writes)
        assertEquals(text, store.get(session, id)?.body)
        assertNull(folder.root.listFiles().orEmpty().firstOrNull())
    }
}
