package dev.tribe.app.play

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.Timeline
import androidx.media3.test.utils.StubExoPlayer

/** A player without a video: it runs on the test's clock and ends each episode when [lengthMs] are over. */
internal class HandPlayer(private val lengthMs: Long) : StubExoPlayer() {
    /** The episodes of which it showed a picture, in order, each with the moment of the phone's clock. */
    val seen = mutableListOf<Pair<String, Long>>()
    private val main = Handler(Looper.getMainLooper())
    private val listeners = mutableListOf<Player.Listener>()
    private var episode: String? = null
    private var state = Player.STATE_IDLE
    private var wants = false
    private var place = 0L
    private var since: Long? = null

    override fun addListener(listener: Player.Listener) {
        listeners += listener
    }

    override fun setMediaItems(mediaItems: List<MediaItem>, startIndex: Int, startPositionMs: Long) {
        halt()
        episode = mediaItems[startIndex].mediaId
        place = startPositionMs.coerceAtLeast(0)
        state = Player.STATE_IDLE
    }

    override fun prepare() = turn(Player.STATE_READY)

    override fun setPlayWhenReady(playWhenReady: Boolean) {
        if (wants == playWhenReady) return
        wants = playWhenReady
        tell { onPlayWhenReadyChanged(playWhenReady, Player.PLAY_WHEN_READY_CHANGE_REASON_USER_REQUEST) }
        run()
    }

    override fun stop() = turn(Player.STATE_IDLE)

    override fun removeMediaItems(fromIndex: Int, toIndex: Int) {
        episode = null
    }

    public override fun seekTo(index: Int, positionMs: Long, command: Int, repeating: Boolean) {
        halt()
        place = positionMs
        if (state == Player.STATE_ENDED) state = Player.STATE_READY
        run()
    }

    override fun getCurrentMediaItemIndex() = 0

    override fun getCurrentTimeline(): Timeline = Timeline.EMPTY

    override fun getPlaybackState() = state

    override fun getPlayWhenReady() = wants

    override fun getDuration() = lengthMs

    override fun getCurrentPosition() = place + (since?.let { SystemClock.uptimeMillis() - it } ?: 0)

    private fun turn(next: Int) {
        if (state == next) return
        halt()
        state = next
        tell { onPlaybackStateChanged(next) }
        run()
    }

    private fun run() {
        val moves = wants && state == Player.STATE_READY && episode != null
        if (moves == (since != null)) return
        if (!moves) return halt()
        since = SystemClock.uptimeMillis()
        main.postAtTime({ turn(Player.STATE_ENDED) }, this, SystemClock.uptimeMillis() + lengthMs - place)
        if (place == 0L || seen.lastOrNull()?.first != episode) seen += checkNotNull(episode) to SystemClock.elapsedRealtime()
        tell { onRenderedFirstFrame() }
        tell { onIsPlayingChanged(true) }
    }

    private fun halt() {
        if (since == null) return
        place = currentPosition
        since = null
        main.removeCallbacksAndMessages(this)
        tell { onIsPlayingChanged(false) }
    }

    private fun tell(what: Player.Listener.() -> Unit) = listeners.toList().forEach(what)
}
