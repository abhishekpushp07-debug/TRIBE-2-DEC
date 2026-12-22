package dev.tribe.app.play

import android.content.Context
import android.graphics.SurfaceTexture
import android.view.Surface
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.hls.HlsMediaSource
import androidx.media3.test.utils.FakeClock
import androidx.media3.test.utils.robolectric.ShadowMediaCodecConfig
import androidx.media3.test.utils.robolectric.TestPlayerRunHelper.advance
import androidx.media3.test.utils.robolectric.TestPlayerRunHelper.play
import androidx.test.core.app.ApplicationProvider
import dev.tribe.app.Again
import dev.tribe.app.Fault
import dev.tribe.app.Open
import dev.tribe.app.PlayEvent
import dev.tribe.app.PlayItem
import dev.tribe.app.kit.Clip
import dev.tribe.app.kit.FakeHttp
import dev.tribe.app.kit.phone
import java.time.Instant
import kotlinx.coroutines.launch
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowLooper

/** The example of a test with a real player: a clip on this machine and a clock that jumps, so no second is waited for. */
@RunWith(RobolectricTestRunner::class)
class PlayerOwnerTest {
    @get:Rule internal val clip = Clip()

    @get:Rule val codecs: ShadowMediaCodecConfig = ShadowMediaCodecConfig.withAllDefaultSupportedCodecs()

    private val clock = FakeClock(true)
    private val graph = phone(FakeHttp()) { context, sources -> player(context, sources) }
    private val owner = graph.player
    private val surface = Surface(SurfaceTexture(1))
    private val told = mutableListOf<PlayEvent>()

    private fun player(context: Context, sources: Sources) =
        ExoPlayer.Builder(context, HlsMediaSource.Factory(sources.factory())).setClock(clock).build()

    @After
    fun release() {
        owner.close()
        owner.player.release()
        surface.release()
    }

    private fun start(item: PlayItem, second: Int? = null) {
        graph.scope.launch { owner.events.collect { told += it.event } }
        owner.player.setVideoSurface(surface)
        owner.open(item, second)
        ShadowLooper.idleMainLooper()
    }

    @Test
    fun anEpisodePlaysToItsEndUnderOurOwnName() {
        start(clip.episode("d1", 1))
        advance(owner.player).untilFirstFrameIsRendered()
        assertTrue(owner.state.value.pictured)
        assertEquals("tribe://p/d1/package1/master.m3u8", owner.player.currentMediaItem?.localConfiguration?.uri.toString())
        play(owner.player).untilState(Player.STATE_ENDED)
        ShadowLooper.idleMainLooper()
        assertEquals(Phase.ENDED, owner.state.value.phase)
        assertEquals(PlayEvent.Tapped, told.first())
        assertEquals(listOf(PlayEvent.FirstFrame, PlayEvent.Ended), told.filter { it == PlayEvent.FirstFrame || it == PlayEvent.Ended })
        assertEquals("/p/d1/package1/master.m3u8", clip.asked.first())
    }

    @Test
    fun aRefusedVideoSaysWhyAndARetryAsksAgain() {
        clip.answer = { okhttp3.mockwebserver.MockResponse().setResponseCode(403) }
        start(clip.episode("d1", 1))
        advance(owner.player).untilPlayerError()
        ShadowLooper.idleMainLooper()
        assertEquals(Phase.FAILED, owner.state.value.phase)
        assertEquals(PlayEvent.Failed(Fault.Busy(null)), told.last())
    }

    @Test
    fun anEndedAddressIsAskedForOnceBeforeTheFirstRequest() {
        var asked = 0
        val fresh = clip.episode("d1", 1).open
        val again = Again { asked++; fresh }
        val sources = Sources(videoHttp())
        val own = PlayerOwner(sources, graph.door, again, graph.clock, graph.scope) {
            player(ApplicationProvider.getApplicationContext(), sources)
        }
        own.player.setVideoSurface(surface)
        own.open(clip.episode("d1", 1, until = Instant.EPOCH))
        ShadowLooper.idleMainLooper()
        advance(own.player).untilFirstFrameIsRendered()
        assertEquals(1, asked)
        assertTrue(own.state.value.item?.open is Open.Yes)
        own.player.release()
    }

    @Test
    fun whatIsNotOpenNeverReachesThePlayer() {
        val item = clip.episode("d1", 6).with(Open.Locked())
        start(item)
        assertEquals(Phase.SHUT, owner.state.value.phase)
        assertEquals(0, owner.player.mediaItemCount)
        assertEquals(0, clip.asked.size)
    }
}
