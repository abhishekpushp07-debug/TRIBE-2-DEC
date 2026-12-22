package dev.tribe.app.kit

import androidx.compose.runtime.Composable
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.SemanticsNodeInteractionsProvider
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.then
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import dev.tribe.app.shell.InLanguage
import org.junit.Assert.assertTrue

/** One way in which a screen is looked at. */
internal data class Look(val width: Int, val letters: Int, val language: String) {
    @Composable
    fun Around(content: @Composable () -> Unit) = DeviceConfigurationOverride(
        DeviceConfigurationOverride.ForcedSize(DpSize(width.dp, 720.dp)) then
            DeviceConfigurationOverride.FontScale(letters / 100f),
    ) { InLanguage(language, content) }

    companion object {
        /** The narrowest phone and an open tablet, plain and twice as large letters, both languages. */
        val ALL = listOf(320, 1_280).flatMap { width ->
            listOf(100, 200).flatMap { letters -> listOf("en", "hi").map { Look(width, letters, it) } }
        }
    }
}

/** Everything that is wrong with what is drawn now, in words; an empty list is a good screen. */
internal fun SemanticsNodeInteractionsProvider.faults(): List<String> {
    val root = onNode(isRoot()).fetchSemanticsNode()
    val touch = with(root.layoutInfo.density) { 48.dp.toPx() } - 0.5f
    val spoken = root.all().filter { it.words().isNotBlank() }
    val order = spoken.firstOrNull()?.takeIf { SemanticsProperties.Heading !in it.config }
        ?.let { "the reader begins with '${it.words()}' and not with the name of the page" }
    val touched = root.all().filter { SemanticsActions.OnClick in it.config }.flatMap { node ->
        val name = node.words()
        listOfNotNull(
            "something to tap has no name".takeIf { name.isBlank() },
            "'$name' is ${node.size} pixels and not 48 dp".takeIf { node.size.width < touch || node.size.height < touch },
        )
    }
    return listOfNotNull(order) + touched + cut(root)
}

/** Texts that end outside the screen or inside a box that is too small. */
private fun SemanticsNodeInteractionsProvider.cut(merged: SemanticsNode): List<String> {
    val root = onNode(isRoot(), useUnmergedTree = true).fetchSemanticsNode()
    return root.all().filter { SemanticsProperties.Text in it.config }.mapNotNull { node ->
        val end = node.positionInRoot + Offset(node.size.width.toFloat(), node.size.height.toFloat())
        val layout = mutableListOf<TextLayoutResult>()
        val measured = node.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.invoke(layout) == true
        val why = when {
            measured && layout.any { it.hasVisualOverflow } -> "does not fit into its box"
            !node.inside(SemanticsProperties.HorizontalScrollAxisRange) &&
                (node.positionInRoot.x < -0.5f || end.x > merged.size.width + 0.5f) -> "ends outside the screen"
            !node.inside(SemanticsProperties.VerticalScrollAxisRange) &&
                (node.positionInRoot.y < -0.5f || end.y > merged.size.height + 0.5f) -> "cannot be reached"
            else -> null
        }
        why?.let { "'${node.words()}' $it" }
    }
}

private fun SemanticsNode.inside(axis: androidx.compose.ui.semantics.SemanticsPropertyKey<*>): Boolean =
    generateSequence(parent) { it.parent }.any { axis in it.config }

private fun SemanticsNode.all(): List<SemanticsNode> = listOf(this) + children.flatMap { it.all() }

private fun SemanticsNode.words(): String = (
    config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() +
        config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text } +
        listOfNotNull(config.getOrNull(SemanticsActions.OnClick)?.label)
    ).joinToString(" ")

/** What has to be true of every screen in each of its [states]: a name for the reader, 48 dp to tap, nothing cut. */
internal fun AppRule.holdsEverywhere(states: List<Shown>) {
    val wrong = states.flatMap { shown ->
        Look.ALL.flatMap { look ->
            show { look.Around(shown.draw) }
            compose.faults().map { "${shown.screen.line}, ${shown.state}, $look: $it" }
        }
    }
    assertTrue(wrong.distinct().joinToString("\n", "\n"), wrong.isEmpty())
}
