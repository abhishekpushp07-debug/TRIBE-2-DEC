package dev.tribe.app.watch

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import dev.tribe.app.OffMain
import dev.tribe.app.shell.TABLES
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class DraftsTest {
    init {
        OffMain.inline = true
    }

    private val app = ApplicationProvider.getApplicationContext<Application>()
    private val drafts = Drafts(ViewerDb(app, File(app.noBackupFilesDir, "drafts.db"), TABLES))

    @Test
    fun theLongestTextComesBackWholeAndALongerOneNeverStopsThePage() = runBlocking {
        val longest = "क".repeat(Drafts.LONGEST)
        drafts.keep(DraftRow("comment d1/e1", longest))
        assertEquals(longest, drafts.read("comment d1/e1")?.body)
        drafts.keep(DraftRow("comment d1/e2", longest + "क"))
        assertNull(drafts.read("comment d1/e2"))
    }

    @Test
    fun theNameSaysWhatADraftBelongsTo() = runBlocking {
        for (name in listOf("comment d1/e1", "comment d1/e2", "comment_d1", "episode e1")) drafts.keep(DraftRow(name, name))
        drafts.keep(DraftRow("episode e1", "again", version = "3", operation = "o1"))
        assertEquals(listOf("comment d1/e1", "comment d1/e2"), drafts.begins("comment ").map { it.body })
        assertEquals("again 3 o1", drafts.read("episode e1")?.run { "$body $version $operation" })
        drafts.drop("episode e1")
        assertNull(drafts.read("episode e1"))
    }
}
