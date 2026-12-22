package dev.tribe.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextAlign
import dev.tribe.app.LocalGraph
import dev.tribe.app.Picture

/**
 * A picture of a drama or an episode, as large as its place. Until it is there, and when it never comes, its [title] stands
 * on glass. Nothing here is spoken: the card around it says what it is.
 */
@Composable
internal fun Cover(
    picture: Picture?,
    title: String,
    modifier: Modifier = Modifier,
    shape: Shape = Galaxy.card,
    fit: ContentScale = ContentScale.Crop,
) {
    val pictures = LocalGraph.current.pictures
    BoxWithConstraints(modifier.clip(shape).background(Galaxy.nebula), Alignment.Center) {
        val width = constraints.maxWidth
        var drawn by remember(picture, width) { mutableStateOf(picture?.let { pictures.here(it, width) }) }
        LaunchedEffect(picture, width) {
            if (drawn == null && picture != null) drawn = pictures.load(picture, width)
        }
        drawn?.let { Image(it.asImageBitmap(), null, Modifier.fillMaxSize(), contentScale = fit) }
            ?: Box(Modifier.padding(Galaxy.gap)) { Text(title, style = Galaxy.label, align = TextAlign.Center) }
    }
}
