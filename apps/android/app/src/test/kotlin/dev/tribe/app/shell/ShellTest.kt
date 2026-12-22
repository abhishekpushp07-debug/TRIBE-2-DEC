package dev.tribe.app.shell

import android.content.ComponentName
import android.content.pm.ActivityInfo
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import dev.tribe.app.MainActivity
import dev.tribe.app.R
import dev.tribe.app.Screen
import dev.tribe.app.SheetPage
import dev.tribe.app.Target
import dev.tribe.app.kit.WholeApp
import dev.tribe.app.player.SheetRoom
import dev.tribe.app.ui.Text
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ShellTest {
    @get:Rule internal val app = WholeApp()
    private val compose get() = app.compose

    private fun tab(name: String) = compose.onNode(hasText(name) and isSelectable())

    private fun page(name: String) = compose.onNode(hasText(name) and isHeading())

    private fun back(scenario: ActivityScenario<MainActivity>) {
        scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
        compose.waitForIdle()
    }

    @Test
    fun backClosesTheSheetThenThePlayerThenThePageThenGoesToTheFirstTab() {
        val scenario = app.start(MainActivity.opens(app.graph.app, Screen.Channel("asha")))
        page("Channel").assertIsDisplayed()
        tab("You").performClick()
        lateinit var model: ShellModel
        scenario.onActivity { model = checkNotNull(it.shell) }
        compose.runOnIdle {
            model.open(Screen.History)
            model.play(Target("d1", 6))
            model.show(SheetPage(R.string.settings_settings_title) { Text("inside the sheet") })
        }
        compose.onNodeWithText("inside the sheet").assertIsDisplayed()
        back(scenario)
        compose.onNodeWithText("inside the sheet").assertDoesNotExist()
        assertEquals(Target("d1", 6), app.graph.player.state.value.target)
        back(scenario)
        page("History").assertIsDisplayed()
        back(scenario)
        tab("You").assertIsSelected()
        back(scenario)
        page("Channel").assertIsDisplayed()
        back(scenario)
        tab("Home").assertIsSelected()
        scenario.onActivity { assertFalse("now it is Android's turn", it.onBackPressedDispatcher.hasEnabledCallbacks()) }
    }

    @Test
    fun aSheetCanHideThePlayerFromTheReaderAndTakeThatBackAgain() {
        val scenario = app.start()
        var typing by mutableStateOf(true)
        app.server.answers("getPublicDrama")
        tab("Home").assertIsSelected()
        scenario.onActivity {
            checkNotNull(it.shell).run {
                play(Target("d1", 1))
                show(SheetPage(R.string.settings_settings_title, { SheetRoom(hidesPlayer = typing) }) { Text("a text field") })
            }
        }
        val below = compose.onNodeWithText("Episode 1", substring = true)
        below.assertDoesNotExist()
        compose.runOnIdle { typing = false }
        below.assertExists()
    }

    @Test
    fun anotherLanguageChangesTheWordsAndNotTheActivity() {
        val scenario = app.start()
        lateinit var before: MainActivity
        scenario.onActivity { before = it }
        tab("Following").performClick()
        compose.runOnIdle { app.graph.language.choose("hi") }
        tab("फ़ॉलो").assertIsSelected()
        compose.runOnIdle { app.graph.language.choose("en") }
        tab("Following").assertIsSelected()
        scenario.onActivity { assertSame(before, it) }
    }

    @Test
    fun aKilledProcessComesBackToTheSamePage() {
        val scenario = app.start()
        tab("You").performClick()
        scenario.onActivity { checkNotNull(it.shell).open(Screen.MyList) }
        compose.waitForIdle()
        scenario.recreate()
        page("My List").assertIsDisplayed()
        back(scenario)
        tab("You").assertIsSelected()
    }

    @Test
    fun theManifestTakesEveryChangeOfThePhoneItself() {
        val info = app.graph.app.packageManager.getActivityInfo(
            ComponentName(app.graph.app, MainActivity::class.java),
            0,
        )
        assertEquals(ActivityInfo.LAUNCH_SINGLE_TASK, info.launchMode)
        val taken = ActivityInfo.CONFIG_ORIENTATION or ActivityInfo.CONFIG_SCREEN_SIZE or
            ActivityInfo.CONFIG_SMALLEST_SCREEN_SIZE or ActivityInfo.CONFIG_SCREEN_LAYOUT or
            ActivityInfo.CONFIG_FONT_SCALE or ActivityInfo.CONFIG_LOCALE or ActivityInfo.CONFIG_DENSITY or
            ActivityInfo.CONFIG_UI_MODE or ActivityInfo.CONFIG_KEYBOARD or ActivityInfo.CONFIG_NAVIGATION
        assertEquals(taken, info.configChanges and taken)
    }
}
