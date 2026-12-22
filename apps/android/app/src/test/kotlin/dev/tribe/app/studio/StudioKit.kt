package dev.tribe.app.studio

import android.app.Application
import android.content.res.Configuration
import android.net.ConnectivityManager
import android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET
import android.net.NetworkCapabilities.NET_CAPABILITY_NOT_METERED
import android.net.NetworkCapabilities.NET_CAPABILITY_NOT_SUSPENDED
import android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteractionsProvider
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.Density
import androidx.test.core.app.ApplicationProvider
import dev.tribe.app.Holder
import dev.tribe.app.LocalGraph
import dev.tribe.app.LocalHolder
import dev.tribe.app.LocalNav
import dev.tribe.app.PageState
import dev.tribe.app.kit.AppRule
import dev.tribe.app.net.HttpReply
import dev.tribe.app.net.HttpRequest
import dev.tribe.contracts.ListEpisodesEpisode
import dev.tribe.contracts.ListEpisodesEpisodeForm
import dev.tribe.contracts.readJson
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowNetworkCapabilities

/** An answer of the server in JSON. */
internal fun said(body: Any, status: Int = 200) = HttpReply(status, body.toString().encodeToByteArray())

internal fun refused(status: Int, code: String, vararg more: Pair<String, Any>) =
    said(JSONObject(mapOf("status" to status, "code" to code) + more), status)

internal fun HttpRequest.json() = JSONObject((body ?: ByteArray(0)).decodeToString())

internal fun JSONArray.rows(): List<JSONObject> = List(length(), ::getJSONObject)

private const val DAY = "2026-12-01T10:00:00.000Z"

/** A drama as its creator reads it; [change] replaces single fields. */
internal fun dramaJson(vararg change: Pair<String, Any?>) = JSONObject(
    mapOf(
        "id" to "d1", "title" to "Wapsi", "synopsis" to "", "language" to "hi", "genres" to JSONArray(listOf("family")),
        "rating" to JSONObject.NULL, "descriptors" to JSONArray(), "ai_made" to false, "free_episodes" to 5,
        "completed" to false, "planned_episodes" to 60, "listed" to true, "next_drama_id" to JSONObject.NULL,
        "state" to "draft", "held" to false, "release_at" to JSONObject.NULL, "published_at" to JSONObject.NULL,
        "revision" to 3, "created_at" to DAY, "updated_at" to DAY,
    ) + change,
)

internal fun episodeJson(number: Int, vararg change: Pair<String, Any?>) = JSONObject(
    mapOf(
        "id" to "e$number", "number" to number, "season" to 1, "title" to "Title $number", "synopsis" to "",
        "rating" to JSONObject.NULL, "descriptors" to JSONArray(), "state" to "draft", "held" to false,
        "video_ready" to true, "waiting" to JSONObject.NULL, "release_at" to JSONObject.NULL,
        "published_at" to JSONObject.NULL, "revision" to 1,
    ) + change,
)

internal fun episodesJson(episodes: List<JSONObject>) = JSONObject(mapOf("episodes" to JSONArray(episodes)))

/** The same as the client reads it. */
internal fun episode(number: Int): ListEpisodesEpisode =
    ListEpisodesEpisodeForm.read(readJson(episodeJson(number).toString().encodeToByteArray()))

/** The phone has an open line. Call it before the first page: without it Android here has a network that it never tried. */
@Suppress("UnusedReceiverParameter")
internal fun AppRule.online() {
    val phone = ApplicationProvider.getApplicationContext<Application>()
    val service = phone.getSystemService(ConnectivityManager::class.java)
    val open = ShadowNetworkCapabilities.newInstance()
    for (one in listOf(NET_CAPABILITY_INTERNET, NET_CAPABILITY_VALIDATED, NET_CAPABILITY_NOT_METERED, NET_CAPABILITY_NOT_SUSPENDED)) {
        shadowOf(open).addCapability(one)
    }
    shadowOf(service).setNetworkCapabilities(service.activeNetwork, open)
}

/** What the shell puts around a page, for a test that draws it itself. */
@Composable
internal fun AppRule.Inside(content: @Composable () -> Unit) {
    val holder = remember { Holder() }
    CompositionLocalProvider(LocalGraph provides graph, LocalNav provides nav, LocalHolder provides holder, content = content)
}

/** The phone in another language and with other letters; 2f is Android's 200%. */
@Composable
internal fun Phone(language: String, letters: Float = 1f, content: @Composable () -> Unit) {
    val here = LocalConfiguration.current
    val there = Configuration(here).apply { setLocale(Locale.forLanguageTag(language)) }
    CompositionLocalProvider(
        LocalConfiguration provides there,
        LocalResources provides LocalContext.current.createConfigurationContext(there).resources,
        LocalDensity provides Density(LocalDensity.current.density, letters),
        content = content,
    )
}

/** Every node that is drawn now. */
internal fun SemanticsNodeInteractionsProvider.nodes(): List<SemanticsNode> {
    fun below(node: SemanticsNode): List<SemanticsNode> = listOf(node) + node.children.flatMap(::below)
    return below(onRoot(useUnmergedTree = true).fetchSemanticsNode())
}

internal fun SemanticsNode.words(): String =
    config.getOrNull(SemanticsProperties.Text)?.joinToString(" ") { it.text }.orEmpty()

/** Nothing on the page is wider than the phone, and no line of text is cut or lies under its neighbour's edge. */
internal fun AppRule.nothingCut(where: String) {
    val all = compose.nodes()
    val wide = all.first().size.width
    for (node in all) {
        assertTrue("$where: ${node.words()} leaves the page", node.positionInRoot.x >= 0)
        assertTrue("$where: ${node.words()} leaves the page", node.positionInRoot.x + node.size.width <= wide)
        val drawn = mutableListOf<TextLayoutResult>()
        val asked = node.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.invoke(drawn) ?: continue
        assertTrue("$where: ${node.words()} is cut", asked && drawn.all(TextLayoutResult::isWhole))
    }
}

/** Every line of the text ends inside its own place, and none is left out. */
private fun TextLayoutResult.isWhole() = !didOverflowHeight &&
    (0 until lineCount).none { isLineEllipsized(it) || getLineRight(it) - getLineLeft(it) > size.width + 1 }

/** Waits for what comes back from another thread. */
internal fun AppRule.until(what: () -> Boolean) = compose.waitUntil(20_000) {
    compose.waitForIdle()
    what()
}

/** What the reader says when something changes; there is at most one such place on a page. */
internal fun AppRule.live(): String {
    val live = compose.nodes().filter { SemanticsProperties.LiveRegion in it.config }
    assertEquals("one place speaks: ${live.map { it.words() }}", 1, live.size)
    return live.single().words()
}

internal fun hasRole(role: androidx.compose.ui.semantics.Role) = SemanticsMatcher.expectValue(SemanticsProperties.Role, role)

internal fun <T> PageState<T>.data(): T? = (this as? PageState.Ready<T>)?.data

/** Walks down the list of a page and looks at each part of it. */
internal fun AppRule.wholeList(where: String) {
    val list = compose.onNode(hasScrollToIndexAction())
    var index = 0
    while (true) {
        nothingCut("$where $index")
        try {
            list.performScrollToIndex(++index)
        } catch (_: IllegalArgumentException) {
            return assertTrue("$where: the list was walked", index > 1)
        }
    }
}
