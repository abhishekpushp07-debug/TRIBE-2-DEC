package dev.tribe.app.player

import android.view.SurfaceView
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import dev.tribe.app.play.PlayState
import dev.tribe.app.play.PlayerOwner
import dev.tribe.app.ui.Cover

/**
 * The picture of the running video in its own shape, with the cover until the first picture is out. A screenshot shows a
 * black picture and words that can be read: only this surface is secure, the window is not. The player page and the feed
 * draw it; one of them at a time.
 */
@Composable
internal fun Stage(owner: PlayerOwner, state: PlayState, modifier: Modifier = Modifier) = Box(modifier, Alignment.Center) {
    val item = state.item
    if (item != null) {
        AndroidView(
            factory = { context -> SurfaceView(context).apply { setSecure(true) } },
            modifier = Modifier.aspectRatio(state.shape),
            onRelease = { owner.player.clearVideoSurfaceView(it) },
            update = { owner.player.setVideoSurfaceView(it) },
        )
    }
    if (!state.pictured) item?.let { Cover(it.face.cover, it.face.title, Modifier.fillMaxSize()) }
}
