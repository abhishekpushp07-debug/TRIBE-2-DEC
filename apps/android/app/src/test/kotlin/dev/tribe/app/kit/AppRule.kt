package dev.tribe.app.kit

import android.app.Application
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.test.core.app.ApplicationProvider
import dev.tribe.app.Graph
import dev.tribe.app.Holder
import dev.tribe.app.LocalGraph
import dev.tribe.app.LocalHolder
import dev.tribe.app.LocalNav
import dev.tribe.app.Outside
import dev.tribe.app.Screen
import org.junit.Assert.assertEquals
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
    val nav = FakeNav()
    val graph by lazy {
        val phone = ApplicationProvider.getApplicationContext<Application>()
        Graph(phone, Outside(http = server, host = "https://server.test", vault = { MemoryVault() }))
    }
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

    /** What has to be true of every screen in each of its [states]. */
    fun holds(states: List<Shown>) {
        for (shown in states) {
            assertEquals("the line of ${shown.screen} does not bring it back", shown.screen, Screen.of(shown.screen.line))
            show(shown.draw)
        }
    }
}
