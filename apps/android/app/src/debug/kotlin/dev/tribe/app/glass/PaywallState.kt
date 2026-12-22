package dev.tribe.app.glass

/** A reversible comparison only. Neither state grants access. */
internal enum class PaywallState {
    READY, CONFIRMED;

    fun confirm() = CONFIRMED
    fun reset() = READY
}

/** Keep the grab point fixed. A drag that moves back must finish again. */
internal class ConfirmationSlide private constructor(private val origin: Float, private val travel: Float) {
    companion object {
        fun start(x: Float, width: Float, thumb: Float): ConfirmationSlide? {
            if (thumb <= 0f || width < 2 * thumb || x !in 0f..thumb) return null
            return ConfirmationSlide(x, width - thumb)
        }
    }

    fun progress(x: Float) = ((x - origin) / travel).coerceIn(0f, 1f)
    fun finished(x: Float) = x.isFinite() && x - origin >= travel
}
