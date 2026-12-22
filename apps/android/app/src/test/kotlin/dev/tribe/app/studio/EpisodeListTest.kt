package dev.tribe.app.studio

import android.accessibilityservice.AccessibilityServiceInfo
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityManager
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import dev.tribe.app.PageState
import dev.tribe.app.kit.AppRule
import dev.tribe.app.net.HttpReply
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.util.ReflectionHelpers

@RunWith(RobolectricTestRunner::class)
class EpisodeListTest {
    @get:Rule internal val app = AppRule()
    private val rows = (1..500).map { episodeJson(it) }

    @Before
    fun line() = app.online()

    @Test
    fun `VD-821-06 a hundred chosen over five pages outlive a turn and a kill, and one save changes all hundred`() {
        serve()
        var turned by mutableStateOf(false)
        val phone = StateRestorationTester(app.compose)
        phone.setContent {
            val size = if (turned) DpSize(800.dp, 360.dp) else DpSize(360.dp, 800.dp)
            DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(size)) {
                app.Inside { EpisodeListScreen("d1") }
            }
        }
        app.until { app.compose.onAllNodesWithText("0 of 500 selected").fetchSemanticsNodes().size == 1 }
        for (page in 0..4) {
            tap("${page * 100 + 1} to ${page * 100 + 100}")
            for (number in 1..20) tap("Episode ${page * 100 + number}: Title ${page * 100 + number}")
        }
        assertEquals("100 of 500 selected", app.live())

        turned = true
        app.compose.waitForIdle()
        assertEquals("after the turn", "100 of 500 selected", app.live())
        phone.emulateSavedInstanceStateRestore()
        app.until { app.compose.onAllNodesWithText("100 of 500 selected").fetchSemanticsNodes().size == 1 }

        app.compose.onNodeWithText("Change the season").performClick()
        app.compose.onNodeWithContentDescription("Season number").performTextInput("2")
        app.compose.onNodeWithText("Save for all selected").performClick()
        app.until { app.live().endsWith("100 episodes are changed.") }
        val saves = app.server.asked.filter { it.method == "POST" }
        assertEquals("one save", 1, saves.size)
        val sent = saves.single().json().getJSONArray("episodes").rows()
        assertEquals((0..4).flatMap { page -> (1..20).map { "e${page * 100 + it}" } }.toSet(), sent.map { it.getString("id") }.toSet())
        assertEquals(setOf(2), sent.map { it.getInt("season") }.toSet())
    }

    @Test
    fun `VD-603-07 the count is spoken once for each change, in Hindi and in English`() {
        val reader = shadowOf(app.graph.app.getSystemService(AccessibilityManager::class.java))
        reader.setEnabledAccessibilityServiceList(listOf(AccessibilityServiceInfo()))
        reader.setEnabled(true)
        reader.setTouchExplorationEnabled(true)
        for ((language, count) in listOf("en" to "%d of 100 selected", "hi" to "100 में से %d चुने गए")) {
            var chosen by mutableStateOf(emptySet<String>())
            app.show {
                Phone(language) {
                    EpisodeListPage(PageState.Ready(EpisodeList((1..100).map(::episode), chosen))) { tap ->
                        if (tap is ListTap.Choose) chosen = if (tap.on) chosen + tap.ids else chosen - tap.ids
                    }
                }
            }
            assertEquals(count.format(0), app.live())
            for (number in 1..12) {
                app.compose.waitForIdle()
                app.compose.mainClock.advanceTimeBy(1_000)
                val before = reader.sentAccessibilityEvents.size
                tap("Title $number", part = true)
                app.compose.mainClock.advanceTimeBy(1_000)
                app.compose.waitForIdle()
                assertEquals(count.format(number), app.live())
                val place = app.compose.nodes().single { SemanticsProperties.LiveRegion in it.config }.id
                val told = reader.sentAccessibilityEvents.drop(before).filter { event ->
                    event.eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED && event.about() == place
                }
                assertEquals("$language: the count is told once at tick $number: ${told.map { it.contentChangeTypes }}", 1, told.size)
            }
        }
    }

    @Test
    fun `VD-603-07 at 200 percent on 360 dp every row shows its tick, its number and its title, and nothing is cut`() {
        val long = List(6) { number ->
            episode(100 + number).copy(title = "Woh raat jab sab kuch badal gaya aur koi wapas nahi aaya $number")
        }
        for (language in listOf("en", "hi")) {
            app.show {
                Phone(language, letters = 2f) {
                    EpisodeListPage(PageState.Ready(EpisodeList(long, setOf("e100", "e101", "e102", "e103", "e104", "e105"))))
                }
            }
            app.wholeList(language)
            for (row in long) {
                app.compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasText(row.title, substring = true))
                val node = app.compose.onNode(hasText(row.title, substring = true)).fetchSemanticsNode()
                assertTrue("$language ${row.number}", "${row.number}" in node.words())
                assertTrue("$language ${row.number} has its tick", SemanticsProperties.ToggleableState in node.config)
                assertTrue("$language ${row.number} is in sight", node.boundsInRoot.height >= node.size.height - 1)
            }
        }
    }

    @Test
    fun `VD-821-06 of 250 chosen the hundred that fails is named, the others are saved, and the same wish keeps its keys`() {
        var broken = true
        serve { ids -> if (broken && "e101" in ids) refused(409, "MOVE_REFUSED") else null }
        app.show {}
        val desk = EpisodeDesk("d1", StudioCalls(app.graph.api) { app.graph.network.value }, app.graph.pages, app.graph.scope)
        app.until { desk.state.value.data() != null }
        val chosen = desk.state.value.data()?.episodes.orEmpty().take(250)
        desk.season(chosen, 3)
        app.until { desk.saving.value is Saving.Failed }
        assertEquals((101..200).toList(), (desk.saving.value as Saving.Failed).numbers)
        broken = false
        desk.season(chosen, 3)
        app.until { desk.saving.value == Saving.Done(250) }
        val keys = app.server.asked.filter { it.method == "POST" }.map { it.headers["Idempotency-Key"] }
        assertEquals(6, keys.size)
        assertEquals(keys.take(3), keys.drop(3))
    }

    @Test
    fun `VD-821-06 all, the drafts and one season are each chosen with one tap`() {
        val rows = (1..6).map { episode(it).copy(season = if (it > 4) 2 else 1) }
        val names = groups(rows).associate { it.name to it.ids }
        assertEquals(6, names[Group.Name.All]?.size)
        assertEquals(setOf("e5", "e6"), names[Group.Name.Season(2)])
        assertEquals("every one is a draft", null, names[Group.Name.Drafts])
        app.show { EpisodeListPage(PageState.Ready(EpisodeList(rows))) }
        app.compose.onNodeWithText("Episode 1: Title 1").assertIsOff()
    }

    /** The node that an event is about: Android keeps it in the upper half of a hidden number. */
    private fun AccessibilityEvent.about(): Int =
        (ReflectionHelpers.callInstanceMethod<Long>(this, "getSourceNodeId") shr 32).toInt()

    private fun serve(refuse: (Set<String>) -> HttpReply? = { null }) = app.server.on { request ->
        if (request.method != "POST") return@on said(episodesJson(rows))
        val sent = request.json().getJSONArray("episodes").rows().associate { it.getString("id") to it.getInt("season") }
        refuse(sent.keys)?.let { return@on it }
        said(episodesJson(rows.map { row -> sent[row.getString("id")]?.let { JSONObject(row.toString()).put("season", it) } ?: row }))
    }

    private fun tap(text: String, part: Boolean = false) {
        app.compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasText(text, substring = part))
        app.compose.onAllNodesWithText(text, substring = part)[0].performClick()
    }
}
