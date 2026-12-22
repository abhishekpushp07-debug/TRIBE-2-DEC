package dev.tribe.app.glass

import kotlin.math.abs

/** Displacement is always measured from the original touch, including after a reversal. */
internal enum class MiniSwipe {
    TAP, DRAG, READY, CANCELLED;

    fun move(x: Float, y: Float, width: Int, height: Int, slop: Float): MiniSwipe {
        if (this == CANCELLED || width <= 0 || height <= 0 || !x.isFinite() || !y.isFinite()) return CANCELLED
        if (this == TAP) {
            if (x * x + y * y <= slop * slop) return TAP
            if (abs(y) >= abs(x)) return CANCELLED
        }
        if (abs(y) > height / 2f) return CANCELLED
        return if (abs(x) >= width * 0.4f) READY else DRAG
    }
}
