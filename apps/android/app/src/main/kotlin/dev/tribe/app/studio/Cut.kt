package dev.tribe.app.studio

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.unit.IntSize
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/**
 * Which part of a picture becomes its cover: the point that stands in its middle, as a share of the way across and down,
 * and how near it is. The same rule is written in `packages/policy/src/cut.ts`, for the worker that cuts the stored file;
 * the examples in `cuts.json` hold both.
 */
internal data class Cut(val x: Double = 0.5, val y: Double = 0.5, val zoom: Double = 1.0)

/** A part of a picture in whole pixels. */
internal data class Part(val x: Int, val y: Int, val w: Int, val h: Int)

/** Two fingers in a window: where their middle is now, how far it went, and how much nearer they pulled the picture. */
internal class Fingers(val middle: Offset, val pan: Offset = Offset.Zero, val zoom: Float = 1f)

/** As large as 9:16 can be in [picture], nearer by the zoom, moved as far as the picture allows. */
internal fun Cut.of(picture: IntSize): Part {
    val w = max(1, floor(wide(picture) / zoom).toInt())
    val h = max(1, floor(tall(picture) / zoom).toInt())
    return Part(start(x, w, picture.width), start(y, h, picture.height), w, h)
}

/** The cut after [fingers] moved in a [window] of 9:16: the point of the picture that they hold stays under them. */
internal fun Cut.moved(picture: IntSize, window: Size, fingers: Fingers): Cut {
    val next = (zoom * fingers.zoom).coerceIn(1.0, most(picture))
    val across = with(fingers) { Along(picture.width, wide(picture), (middle.x - pan.x) / window.width, middle.x / window.width) }
    val down = with(fingers) { Along(picture.height, tall(picture), (middle.y - pan.y) / window.height, middle.y / window.height) }
    return Cut(across.middle(x, zoom, next), down.middle(y, zoom, next), next)
}

/** Nearer than this a cover would hold fewer than [LEAST] real pixels across. */
internal fun most(picture: IntSize): Double = (wide(picture) / LEAST).coerceIn(1.0, 10.0)

/** One direction: the picture is [whole] long, the largest cut [size]; the fingers went [from] here [to] there in the window. */
private class Along(val whole: Int, val size: Double, val from: Float, val to: Float) {
    fun middle(at: Double, before: Double, after: Double): Double {
        val held = at * whole + (from - 0.5) * size / before
        val half = size / after / 2
        return (held - (to - 0.5) * size / after).coerceIn(half, whole - half) / whole
    }
}

private const val LEAST = 540.0

private fun wide(picture: IntSize) = min(picture.width.toDouble(), picture.height * 9 / 16.0)

private fun tall(picture: IntSize) = min(picture.height.toDouble(), picture.width * 16 / 9.0)

private fun start(at: Double, size: Int, whole: Int) = floor(at * whole - size / 2.0 + 0.5).toInt().coerceIn(0, whole - size)
