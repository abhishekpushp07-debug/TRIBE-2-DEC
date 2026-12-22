package dev.tribe.app.play

import android.content.Context
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.hls.HlsMediaSource

/** Video over the phone's own stack. */
internal fun videoHttp(): DataSource.Factory =
    DefaultHttpDataSource.Factory().setConnectTimeoutMs(8_000).setReadTimeoutMs(8_000)

/** The player of this app: HLS through [sources], and quiet when a call comes in or the headphones are pulled out. */
internal fun makePlayer(context: Context, sources: Sources): ExoPlayer =
    ExoPlayer.Builder(context, HlsMediaSource.Factory(sources.factory()))
        .setAudioAttributes(
            AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(),
            true,
        )
        .setHandleAudioBecomingNoisy(true)
        .build()
