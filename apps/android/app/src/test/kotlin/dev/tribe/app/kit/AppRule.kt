package dev.tribe.app.kit

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createComposeRule
import dev.tribe.app.Holder
import dev.tribe.app.LocalGraph
import dev.tribe.app.LocalHolder
import dev.tribe.app.LocalNav
import dev.tribe.app.Screen
import dev.tribe.app.net.Network
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.rules.TestRule
import org.junit.runner.Description
import org.junit.runners.model.Statement

/**
 * A phone for one test: pages are drawn as the shell draws them, the outside world is a [server] of written answers and
 * [nav] writes down where a page wants to go. `app.show { DramaScreen("d1") }`, then ask [compose].
 */
internal class AppRule : TestRule {
    val compose = createComposeRule()
    val server = FakeHttp()

    /** The line of the phone; a test takes it away. */
    val line = MutableStateFlow(Network.OPEN)
    val nav = FakeNav()
    val graph by lazy { phone(server, line) }
    private var drawn by mutableStateOf<(@Composable () -> Unit)?>(null)
    private var started = false

    override fun apply(base: Statement, description: Description): Statement = compose.apply(base, description)

    /** Draws [content] in the place of what was there before. */
    fun show(content: @Composable () -> Unit) {
        drawn = content
        if (!started) {
            started = true
            compose.setContent {
                key(drawn) {
                    CompositionLocalProvider(
                        LocalGraph provides graph,
                        LocalNav provides nav,
                        LocalHolder provides Holder(),
                    ) { drawn?.invoke() }
                }
            }
        }
        compose.waitForIdle()
    }

    /**
     * What has to be true of every screen in each of its [states], on a narrow phone and on an open tablet, in both
     * languages, with plain letters and with letters twice as large: the reader begins with the name of the page, whatever
     * can be tapped has a name and 48 dp, and no text is cut or out of reach.
     */
    fun holds(states: List<Shown>) {
        val wrong = states.flatMap { shown ->
            assertEquals("the line of ${shown.screen} does not bring it back", shown.screen, Screen.of(shown.screen.line))
            Look.ALL.flatMap { look ->
                show { look.Around(shown.draw) }
                compose.faults().map { "${shown.screen.line}, ${shown.state}, $look: $it" }
            }
        }
        assertTrue(wrong.distinct().joinToString("\n", "\n"), wrong.isEmpty())
    }
}
