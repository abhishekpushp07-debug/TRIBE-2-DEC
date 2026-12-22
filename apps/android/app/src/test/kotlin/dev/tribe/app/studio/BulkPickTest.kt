package dev.tribe.app.studio

import android.app.Activity
import android.content.ClipData
import android.content.ContentProvider
import android.content.ContentValues
import android.content.Intent
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.LocalActivityResultRegistryOwner
import androidx.activity.result.ActivityResultRegistry
import androidx.activity.result.ActivityResultRegistryOwner
import androidx.activity.result.contract.ActivityResultContract
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.core.app.ActivityOptionsCompat
import dev.tribe.app.PageState
import dev.tribe.app.kit.AppRule
import dev.tribe.app.net.HttpReply
import dev.tribe.app.net.HttpRequest
import dev.tribe.contracts.CreateDramaBodyRating
import dev.tribe.contracts.DeclareDramaRightsBodyMusic
import dev.tribe.contracts.DeclareDramaRightsBodyPicture
import java.io.IOException
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class BulkPickTest {
    @get:Rule internal val app = AppRule()

    /** 60 files, among them a copy of 5, a copy of 9 and one without a number; nothing is called 58, 59 or 60. */
    private val names = (1..57).map { "ep$it.mp4" } + listOf("ep5 (1).mp4", "Episode 09 final.mp4", "trailer cut.mp4")

    @Before
    fun line() = app.online()

    private fun files(names: List<String>) = names.map { Picked("content://files/$it", it, 1000) }

    @Test
    fun `VD-821-05 sixty files with two doubles and one without a number - 57 placed in order, 3 marked with their reason`() {
        val rows = place(files(names.shuffled()), emptyMap())
        val placed = rows.filter { it.mark == null }
        assertEquals((1..57).toList(), placed.map { it.number })
        assertEquals((1..57).map { "ep$it.mp4" }, placed.map { it.file.name })
        assertEquals(
            mapOf("ep5 (1).mp4" to Mark.DOUBLE, "Episode 09 final.mp4" to Mark.DOUBLE, "trailer cut.mp4" to Mark.MISSING),
            rows.filter { it.mark != null }.associate { it.file.name to it.mark },
        )
    }

    @Test
    fun `VD-821-05 a number that the drama has is marked, a season that begins again goes on, and a typed number wins`() {
        val rows = place(files(listOf("ep1.mp4", "ep2.mp4", "ep 3-4.mp4")), mapOf(1 to 1))
        assertEquals(listOf(Mark.TAKEN, null, Mark.DOUBTFUL), rows.map { it.mark })
        val seasons = place(files(listOf("S2E01.mp4", "S1E01.mp4", "S1E02.mp4", "S2E02.mp4")), emptyMap())
        assertEquals(listOf("S1E01.mp4", "S1E02.mp4", "S2E01.mp4", "S2E02.mp4"), seasons.map { it.file.name })
        assertEquals(listOf(1, 2, 3, 4), seasons.map { it.number })
        assertEquals(listOf(21), place(files(listOf("S2E01.mp4")), (1..20).associateWith { 1 }).map { it.number })
        val typed = place(files(listOf("ep1.mp4", "ep2.mp4")), emptyMap(), ByHand(mapOf("content://files/ep2.mp4" to 1)))
        assertEquals(mapOf("ep1.mp4" to null, "ep2.mp4" to Mark.DOUBLE), typed.associate { it.file.name to it.mark })
    }

    @Test
    fun `VD-821-05 picked at once, settled on the page and sent with one yes - rating and rights are asked once`() {
        answers()
        open()
        app.compose.onNodeWithText("Pick videos").performClick()
        app.until { app.live().startsWith("57 of 60") }
        assertEquals("57 of 60 files have their number. 3 files need you.", app.live())
        reach("Settle the files above first. Nothing has been sent.")
        assertEquals("nothing is sent before the yes", setOf("GET"), app.server.asked.map { it.method }.toSet())

        choose("Give them the free numbers")
        assertEquals("60 of 60 files have their number.", app.live())
        for (word in listOf("Once for all episodes", "Who may watch this drama?", "Whose videos are these?")) {
            reach(word)
            app.compose.onAllNodesWithText(word).assertCountEquals(1)
        }
        choose("From 13 years (UA 13+)")
        for (question in 0..2) app.compose.onAllNodesWithText("Mine")[question].performScrollTo().performClick()
        app.compose.onAllNodesWithText("Mine")[2].assertIsSelected()
        choose("Make the drafts")
        app.until { app.compose.onAllNodesWithText("See the uploads").fetchSemanticsNodes().size == 1 }

        val writes = app.server.asked.filter { it.method != "GET" }
        assertEquals(listOf("PATCH", "PUT", "POST"), writes.map { it.method })
        assertEquals("UA13", writes[0].json().getString("rating"))
        assertEquals("own", writes[1].json().getString("music"))
        val sent = writes[2].json().getJSONArray("episodes").rows().map { it.getInt("number") }
        assertEquals((1..60).toList(), sent)
    }

    @Test
    fun `VD-821-05 an answer that got lost makes no second draft, and what was saved is not asked again`() {
        var lost = true
        answers { request ->
            if (request.method == "POST" && lost) throw IOException("cut") else null
        }
        val handed = mutableListOf<DraftFile>()
        app.show {}
        val page = BulkPicker("d1", StudioCalls(app.graph.api) { app.graph.network.value }, app.graph.scope) { handed += it }
        app.until { page.state.value.data() != null }
        page.add(files(listOf("ep1.mp4", "ep2.mp4")))
        page.tap(PickTap.Answer(MINE))
        page.tap(PickTap.Send)
        app.until { page.state.value.data()?.step is Step.Failed }
        assertTrue(handed.isEmpty())
        lost = false
        page.tap(PickTap.Send)
        app.until { page.state.value.data()?.step == Step.Made(2) }
        val writes = app.server.asked.filter { it.method != "GET" }
        assertEquals(1, writes.count { it.method == "PATCH" })
        assertEquals(1, writes.count { it.method == "PUT" })
        assertEquals("one key", 1, writes.filter { it.method == "POST" }.map { it.headers["Idempotency-Key"] }.toSet().size)
        assertEquals(listOf("e1" to "ep1.mp4", "e2" to "ep2.mp4"), handed.map { it.episode to it.file.name })
    }

    @Test
    fun `VD-821-05 at 200 percent in both languages nothing of the page is cut`() {
        val pick = BulkPick(Drama(1, mapOf(3 to 1), rated = false, declared = false), files(names.take(6) + names.takeLast(3)))
        for (language in listOf("en", "hi")) {
            app.show { Phone(language, letters = 2f) { BulkPickPage(PageState.Ready(pick)) {} } }
            app.wholeList(language)
        }
    }

    private fun answers(first: (HttpRequest) -> HttpReply? = { null }) {
        app.server.on { request ->
            when {
                request.address.endsWith("/episodes") && request.method == "POST" ->
                    said(episodesJson(request.json().getJSONArray("episodes").rows().map { episodeJson(it.getInt("number")) }))
                request.address.endsWith("/episodes") -> said(episodesJson(emptyList()))
                request.address.endsWith("/rights") && request.method == "PUT" ->
                    said(JSONObject(request.json().toString()).put("proof", JSONObject.NULL).put("realPerson", false)
                        .put("personConsent", false).put("declaredAt", "2026-12-22T10:00:00.000Z"))
                request.address.endsWith("/rights") -> refused(404, "NOT_FOUND")
                else -> said(dramaJson())
            }
        }
        app.server.on(first)
    }

    /** The screen itself; Android's list of files answers at once with all [names]. */
    private fun open() {
        Robolectric.buildContentProvider(NamedFiles::class.java).create("files")
        val picks = object : ActivityResultRegistryOwner {
            override val activityResultRegistry = object : ActivityResultRegistry() {
                override fun <I, O> onLaunch(
                    requestCode: Int,
                    contract: ActivityResultContract<I, O>,
                    input: I,
                    options: ActivityOptionsCompat?,
                ) {
                    val uris = names.map { Uri.parse("content://files/").buildUpon().appendPath(it).build() }
                    val clip = ClipData.newRawUri(null, uris.first())
                    uris.drop(1).forEach { clip.addItem(ClipData.Item(it)) }
                    dispatchResult(requestCode, Activity.RESULT_OK, Intent().apply { clipData = clip })
                }
            }
        }
        app.show { CompositionLocalProvider(LocalActivityResultRegistryOwner provides picks) { BulkPickScreen("d1") } }
        app.until { app.compose.onAllNodesWithText("Pick videos").fetchSemanticsNodes().size == 1 }
    }

    private fun reach(text: String) =
        app.compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasText(text))

    private fun choose(text: String) {
        reach(text)
        app.compose.onNodeWithText(text).performClick()
    }
}

private val MINE = SetForm(
    CreateDramaBodyRating.U,
    DeclareDramaRightsBodyPicture.OWN,
    DeclareDramaRightsBodyPicture.OWN,
    DeclareDramaRightsBodyMusic.NONE,
)

/** A place of files that knows their names. */
class NamedFiles : ContentProvider() {
    override fun onCreate() = true

    override fun query(uri: Uri, columns: Array<String>?, where: String?, values: Array<String>?, order: String?): Cursor =
        MatrixCursor(arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)).apply { addRow(arrayOf<Any?>(uri.lastPathSegment, 1000L)) }

    override fun getType(uri: Uri) = "video/mp4"

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, where: String?, values: Array<String>?) = 0

    override fun update(uri: Uri, values: ContentValues?, where: String?, whereArgs: Array<String>?) = 0
}
