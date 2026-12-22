package dev.tribe.app.glass

import kotlin.math.roundToInt

internal enum class Speed(val factor: String) { HALF("0.5×"), NORMAL("1×"), QUICK("1.5×"), DOUBLE("2×") }

/** Paused fixture. A seek edits a timestamp only, never a playback clock. */
internal data class PlayerState(val seconds: Int = 13, val speed: Speed = Speed.NORMAL) {
    companion object {
        const val DURATION = 42
    }

    init {
        require(seconds in 0..DURATION)
    }

    fun seek(target: Float): PlayerState {
        if (!target.isFinite()) return this
        return copy(seconds = target.coerceIn(0f, DURATION.toFloat()).roundToInt())
    }

    fun scrub(x: Float, width: Float, inset: Float): PlayerState {
        val track = width - 2f * inset
        return if (track <= 0f) this else seek((x - inset) / track * DURATION)
    }
}
