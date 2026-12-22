package dev.tribe.app.kit

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.SemanticsNodeInteractionsProvider
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.then
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toSize
import dev.tribe.app.shell.InLanguage

private const val SCREEN = "the screen of the check"

/** One way in which a screen is looked at. */
internal data class Look(val width: Int, val letters: Int, val language: String) {
    @Composable
    fun Around(content: @Composable () -> Unit) = DeviceConfigurationOverride(
        DeviceConfigurationOverride.ForcedSize(DpSize(width.dp, 720.dp)) then
            DeviceConfigurationOverride.FontScale(letters / 100f),
    ) {
        InLanguage(language) { Box(Modifier.testTag(SCREEN).fillMaxSize()) { content() } }
    }

    companion object {
        /** The narrowest phone and an open tablet, plain and twice as large letters, both languages. */
        val ALL = listOf(320, 1_280).flatMap { width ->
            listOf(100, 200).flatMap { letters -> listOf("en", "hi").map { Look(width, letters, it) } }
        }
    }
}

/** Everything that is wrong with what is drawn now, in words; an empty list is a good screen. */
internal fun SemanticsNodeInteractionsProvider.faults(): List<String> {
    val screen = onNodeWithTag(SCREEN).fetchSemanticsNode()
    val order = screen.all().firstOrNull { it.words().isNotBlank() }
        ?.takeIf { SemanticsProperties.Heading !in it.config }
        ?.let { "the reader begins with '${it.words()}' and not with the name of the page" }
    val touched = screen.all().filter { SemanticsActions.OnClick in it.config }.flatMap { node ->
        val name = node.words()
        val least = with(node.layoutInfo.density) { 48.dp.toPx() } - 1f
        listOfNotNull(
            "something to tap has no name".takeIf { name.isBlank() },
            "'$name' is smaller than 48 dp".takeIf { node.size.width < least || node.size.height < least },
        )
    }
    return listOfNotNull(order) + touched + cut()
}

/** Texts that end outside the screen or inside a box that is too small. */
private fun SemanticsNodeInteractionsProvider.cut(): List<String> {
    val screen = onNodeWithTag(SCREEN, useUnmergedTree = true).fetchSemanticsNode()
    val whole = screen.boundsInRoot.inflate(1f)
    return screen.all().filter { SemanticsProperties.Text in it.config }.mapNotNull { node ->
        val place = Rect(node.positionInRoot, node.size.toSize())
        val why = when {
            node.isTooLong() -> "does not fit into its box"
            !node.inside(SemanticsProperties.HorizontalScrollAxisRange) &&
                (place.left < whole.left || place.right > whole.right) -> "ends outside the screen"
            !node.inside(SemanticsProperties.VerticalScrollAxisRange) &&
                (place.top < whole.top || place.bottom > whole.bottom) -> "cannot be reached"
            else -> null
        }
        why?.let { "'${node.words()}' $it" }
    }
}

private fun SemanticsNode.isTooLong(): Boolean {
    val drawn = mutableListOf<TextLayoutResult>()
    val known = config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.invoke(drawn) == true
    return known && drawn.any { text ->
        val lines = 0 until text.lineCount
        text.getLineBottom(lines.last) > size.height + 1f || text.getLineEnd(lines.last) < text.layoutInput.text.length ||
            lines.any { text.isLineEllipsized(it) || text.getLineRight(it) - text.getLineLeft(it) > size.width + 1f }
    }
}

private fun SemanticsNode.inside(axis: SemanticsPropertyKey<*>): Boolean =
    generateSequence(parent) { it.parent }.any { axis in it.config }

private fun SemanticsNode.all(): List<SemanticsNode> = listOf(this) + children.flatMap { it.all() }

private fun SemanticsNode.words(): String = (
    config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() +
        config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text } +
        listOfNotNull(config.getOrNull(SemanticsActions.OnClick)?.label)
    ).joinToString(" ")
