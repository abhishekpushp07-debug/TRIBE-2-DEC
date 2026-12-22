package dev.tribe.app.player

import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import dev.tribe.app.Address
import dev.tribe.app.Face
import dev.tribe.app.GoneReason
import dev.tribe.app.LockedReason
import dev.tribe.app.Open
import dev.tribe.app.PlayItem
import dev.tribe.app.Target
import dev.tribe.app.kit.AppRule
import dev.tribe.app.net.Network
import dev.tribe.app.play.PlayerOwner
import dev.tribe.app.ui.Text
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class PlayerPageTest {
    @get:Rule internal val app = AppRule()
    private val owner: PlayerOwner get() = app.graph.player

    private fun item(open: Open) = PlayItem("d1", "e6", 6, open, Face("The drama"))

    private val yes = Open.Yes("p/d1/k/master.m3u8", Address("https://edge.test/p/d1/k/", "", Instant.MAX))

    private fun show(open: Open, slots: PlayerSlots = PlayerSlots(), sheet: SheetRoom = SheetRoom()) {
        app.show { PlayerPage(owner, slots, sheet) }
        app.compose.runOnIdle { owner.open(item(open)) }
        app.compose.waitForIdle()
    }

    private fun sees(text: String) = app.compose.onNodeWithText(text, substring = true).assertIsDisplayed()

    @Test
    fun oneTapPausesAndTheNextOneGoesOn() {
        show(yes)
        app.compose.onNodeWithText("Play").assertHasClickAction()
        assertTrue(owner.player.playWhenReady)
        app.compose.runOnIdle { owner.pause() }
        app.compose.onNodeWithText("Play").performClick()
        assertTrue(owner.player.playWhenReady)
        sees("Episode 6")
    }

    @Test
    fun everyPartStandsInItsPlaceAndKnowsItsEpisode() {
        val slots = PlayerSlots(
            rail = listOf({ Text("like ${it.item.episode}") }),
            line = listOf({ Text("said ${it.item.number}") }),
            shut = listOf({ Text("wall for ${(it.item.open as Open.Locked).reason}") }),
        )
        show(yes, slots)
        sees("like e6")
        sees("said 6")
        app.compose.runOnIdle { owner.open(item(Open.Locked(LockedReason.ENDED))) }
        sees("wall for ENDED")
        app.compose.onNodeWithText("like e6").assertDoesNotExist()
    }

    @Test
    fun whatIsGoneHasOneCalmCardAndWhatNobodyDrawsLeadsBack() {
        show(Open.Gone(GoneReason.LEGAL))
        sees("removed for a legal reason")
        app.compose.runOnIdle { owner.open(item(Open.PinLock)) }
        app.compose.onNodeWithText("Go back").performClick()
        assertEquals(1, app.nav.backs)
    }

    @Test
    fun aSheetTakesItsHeightAndCanHideThePlayerFromTheReader() {
        show(yes, sheet = SheetRoom(height = 600))
        val bottom = app.compose.onNodeWithText("Episode 6", substring = true).fetchSemanticsNode().boundsInRoot.bottom
        assertTrue("$bottom", bottom <= 1_600 - 600)
        app.show { PlayerPage(owner, PlayerSlots(), SheetRoom(height = 600, hidesPlayer = true)) }
        app.compose.onNodeWithText("Episode 6", substring = true).assertDoesNotExist()
    }

    @Test
    fun withoutANetworkThePageSaysSoAndOffersARetry() {
        app.line.value = Network.NONE
        app.show { PlayerPage(owner, PlayerSlots()) }
        app.compose.runOnIdle { owner.open(Target("d1", 1)) }
        app.compose.waitForIdle()
        sees("You’re offline")
        app.line.value = Network.OPEN
        app.server.answers("getPublicDrama")
        app.compose.onNodeWithText("Try again").performClick()
        sees("Episode 1")
    }
}
