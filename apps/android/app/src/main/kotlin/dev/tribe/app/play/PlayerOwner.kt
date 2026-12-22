package dev.tribe.app.play

import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.exoplayer.ExoPlayer
import dev.tribe.app.Again
import dev.tribe.app.Fault
import dev.tribe.app.Open
import dev.tribe.app.PlayEvent
import dev.tribe.app.PlayItem
import dev.tribe.app.Played
import dev.tribe.app.Target
import dev.tribe.app.net.ServerClock
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * The one door to a running video. It lives in the process and outlives every page, so a turn, a fold, another language or
 * a closed page never touches the player. What may play is decided on the way in, the same for a feed, a link, an alert and
 * "next". Main thread only.
 */
internal class PlayerOwner(
    private val sources: Sources,
    private val door: Door,
    private val again: Again,
    private val clock: ServerClock,
    private val scope: CoroutineScope,
    make: () -> ExoPlayer,
) {
    private val shown = MutableStateFlow(PlayState())
    private val told = MutableSharedFlow<Played>(extraBufferCapacity = 64)
    private var finding: Job? = null
    private var beat: Job? = null

    val state: StateFlow<PlayState> = shown.asStateFlow()

    /** Everything that happened, in order, for the meter and for whoever counts. */
    val events: SharedFlow<Played> = told.asSharedFlow()

    /** The player that Android sees. It is made with the first episode, not with the app. */
    val player: ExoPlayer by lazy { make().apply { addListener(Listener()) } }

    val placeMs: Long get() = if (shown.value.item == null) 0 else player.currentPosition

    /** Null until the playlist has been read. */
    val lengthMs: Long? get() = player.duration.takeIf { shown.value.item != null && it > 0 }

    /** Looks the episode up and plays it. A newer call wins, however slow the older one is. */
    fun open(target: Target) {
        leave()
        shown.value = PlayState(target)
        finding = scope.launch {
            when (val found = door.find(target)) {
                is Found.Episode -> begin(target, found.item, found.placeMs)
                is Found.No -> shown.value = PlayState(target, phase = Phase.FAILED, fault = found.fault)
            }
        }
    }

    /** Plays what a card already holds: nobody is asked as long as its address lives. */
    fun open(item: PlayItem, second: Int? = null) {
        leave()
        val target = Target(item.drama, item.number, second)
        shown.value = PlayState(target, item, Phase.OPENING)
        finding = scope.launch {
            val sure = if (item.open.isSure()) item else item.with(again.ask(item))
            begin(target, sure, second?.times(1000L) ?: door.placeOf(item))
        }
    }

    /** The same episode again, after a fault or after its end. */
    fun retry() {
        shown.value.target?.let(::open)
    }

    fun play() {
        if (shown.value.phase == Phase.ENDED) player.seekTo(0)
        player.play()
    }

    fun pause() = player.pause()

    fun seek(ms: Long) = player.seekTo(ms.coerceAtLeast(0))

    /** Closes the player page. The place is told first. */
    fun close() {
        leave()
        shown.value = PlayState()
    }

    private fun Open.isSure() = when (this) {
        is Open.Yes -> address.until > clock.now()
        is Open.Checking -> false
        else -> true
    }

    private fun leave() {
        finding?.cancel()
        beat?.cancel()
        val before = shown.value
        if (before.item == null || before.phase == Phase.SHUT) return
        if (before.phase != Phase.ENDED) tell(PlayEvent.Left)
        player.stop()
        player.clearMediaItems()
    }

    private fun begin(target: Target, item: PlayItem, placeMs: Long) {
        val open = item.open
        if (open !is Open.Yes) {
            shown.value = PlayState(target, item, if (open is Open.Checking) Phase.FINDING else Phase.SHUT)
            return
        }
        sources.know(item)
        shown.value = PlayState(target, item, Phase.OPENING)
        tell(PlayEvent.Tapped)
        player.setMediaItem(item.media(open.path), placeMs)
        player.prepare()
        player.play()
    }

    private fun tell(event: PlayEvent) {
        val item = shown.value.item ?: return
        told.tryEmit(Played(item, event, player.currentPosition, clock.elapsed()))
    }

    private fun phase(phase: Phase, event: PlayEvent) {
        shown.update { it.copy(phase = phase) }
        tell(event)
    }

    private inner class Listener : Player.Listener {
        override fun onRenderedFirstFrame() {
            if (shown.value.pictured) return
            shown.update { it.copy(pictured = true) }
            tell(PlayEvent.FirstFrame)
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            beat?.cancel()
            if (!isPlaying) return
            phase(Phase.PLAYING, PlayEvent.Moving(player.currentPosition))
            beat = scope.launch {
                while (true) {
                    delay(BEAT_MS)
                    tell(PlayEvent.Moving(player.currentPosition))
                }
            }
        }

        override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
            if (!playWhenReady && player.playbackState in WATCHED) phase(Phase.PAUSED, PlayEvent.Paused)
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            when (playbackState) {
                Player.STATE_BUFFERING -> if (shown.value.pictured && player.playWhenReady) {
                    phase(Phase.WAITING, PlayEvent.Waiting)
                }
                Player.STATE_ENDED -> phase(Phase.ENDED, PlayEvent.Ended)
            }
        }

        override fun onPositionDiscontinuity(
            oldPosition: Player.PositionInfo,
            newPosition: Player.PositionInfo,
            reason: Int,
        ) {
            if (reason == Player.DISCONTINUITY_REASON_SEEK) tell(PlayEvent.Sought)
        }

        override fun onVideoSizeChanged(videoSize: VideoSize) {
            if (videoSize.height == 0) return
            val shape = videoSize.width * videoSize.pixelWidthHeightRatio / videoSize.height
            shown.update { it.copy(shape = shape) }
        }

        override fun onPlayerError(error: PlaybackException) {
            val fault = error.fault()
            shown.update { it.copy(phase = Phase.FAILED, fault = fault) }
            tell(PlayEvent.Failed(fault))
        }
    }

    private companion object {
        /** The place on the phone is at most this old. */
        const val BEAT_MS = 2_000L
        val WATCHED = setOf(Player.STATE_BUFFERING, Player.STATE_READY)
    }
}

private fun PlayItem.media(path: String): MediaItem {
    val words = MediaMetadata.Builder().setTitle(face.title).setTrackNumber(number)
    face.cover?.let { words.setArtworkUri(Uri.parse(it.address.file("720.jpg"))) }
    return MediaItem.Builder()
        .setMediaId(episode)
        .setUri(playName(path))
        .setMimeType(MimeTypes.APPLICATION_M3U8)
        .setMediaMetadata(words.build())
        .build()
}

private fun PlaybackException.fault(): Fault = when (errorCode) {
    PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED,
    PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT -> Fault.Slow
    in IO_ERRORS -> Fault.Busy(null)
    else -> Fault.Unreadable
}

private val IO_ERRORS = PlaybackException.ERROR_CODE_IO_UNSPECIFIED until 3_000
