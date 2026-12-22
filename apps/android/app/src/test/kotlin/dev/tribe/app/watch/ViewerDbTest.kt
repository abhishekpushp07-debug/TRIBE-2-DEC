package dev.tribe.app.watch

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import dev.tribe.app.OffMain
import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ViewerDbTest {
    init {
        OffMain.inline = true
    }

    private val app = ApplicationProvider.getApplicationContext<Application>()
    private val file = File(app.noBackupFilesDir, "viewer-test.db")

    private fun open(vararg tables: Tables) = ViewerDb(app, file, tables.toList())

    private fun ViewerDb.versions() = runBlocking {
        read { all("select folder, version from parts order by folder") { "${it.getString(0)} ${it.getInt(1)}" } }
    }

    @Test
    fun aFolderThatGrowsKeepsItsRowsAndTouchesNoOtherFolder() = runBlocking {
        val first = "create table notes (name text primary key)"
        val old = open(Tables("home", first), Tables("search", "create table words (word text)"))
        old.write("notes") { execSQL("insert into notes values ('kept')") }
        assertEquals(listOf("home 1", "search 1"), old.versions())
        old.close()
        val grown = open(
            Tables("home", first, "alter table notes add column at int"),
            Tables("search", "create table words (word text)"),
            Tables("drama"),
        )
        assertEquals(listOf("home 2", "search 1"), grown.versions())
        assertEquals(listOf("kept"), grown.read { all("select name from notes") { it.getString(0) } })
    }

    @Test
    fun aStepThatFailsChangesNothingAtAll() = runBlocking {
        open(Tables("home", "create table notes (name text)")).run { versions(); close() }
        val broken = open(Tables("home", "create table notes (name text)", "create table more (name text)", "no sql"))
        assertThrows(Exception::class.java) { broken.versions() }
        broken.close()
        assertEquals(listOf("home 1"), open(Tables("home", "create table notes (name text)")).versions())
    }

    @Test
    fun afterTheViewerHasLeftALateWriteDoesNotBringTheFileBack() = runBlocking {
        val db = open(watchTables)
        val places = Places(db)
        places.keep(Place("d1", "e1", 1, 5_000, 95_000, finished = false))
        assertTrue(file.exists())
        db.delete()
        places.keep(Place("d1", "e1", 1, 9_000, 95_000, finished = false))
        assertFalse(file.exists())
        assertThrows(CancellationException::class.java) { runBlocking { places.of("e1") } }
        Unit
    }

    @Test
    fun theListOfPlacesHoldsOneRowForEachDramaTheNewestFirst() = runBlocking {
        var now = 0L
        val places = Places(open(watchTables)) { ++now }
        places.keep(Place("d1", "e1", 1, 5_000, null, finished = true))
        places.keep(Place("d1", "e2", 2, 6_000, null, finished = false))
        places.keep(Place("d2", "e9", 1, 7_000, null, finished = false))
        assertEquals(listOf("e9", "e2"), places.recent(10).first().map { it.episode })
        assertEquals("e2", places.last("d1")?.episode)
        assertNull(places.last("d3"))
    }

    @Test
    fun aRecordGoesOutOnlyWhenItIsClosedAndLeavesOnlyWhenItIsDropped() = runBlocking {
        val records = Records(open(watchTables))
        records.put(Record("r1", "e1", 1, "{}"), closed = false)
        assertEquals(0, records.waiting().size)
        records.closeAll()
        records.put(Record("r2", "e1", 2, "{}"), closed = true)
        assertEquals(listOf("r1", "r2"), records.waiting().map { it.id })
        records.drop(listOf("r1"))
        assertEquals(listOf("r2"), records.waiting().map { it.id })
    }
}
