package dev.tribe.app.design

import dev.tribe.app.shell.displayOption
import kotlin.math.roundToInt

internal enum class Tier { STATIC, LITE, FULL }

/** Evidence applies to this build and phone class only. Never infer it from refresh rate. */
internal data class FrameProof(val lite: Boolean = false, val full: Boolean = false)

internal data class DisplayHints(val sdk: Int, val lowRam: Boolean, val hz: Float) {
    fun supported(proof: FrameProof): Tier = when {
        lowRam || sdk < 31 || !hz.isFinite() || hz.roundToInt() < 60 -> Tier.STATIC
        sdk >= 33 && proof.full -> Tier.FULL
        proof.lite -> Tier.LITE
        else -> Tier.STATIC
    }
}

/** Process ceiling. Activity recreation and late frame samples cannot enable heavier effects. */
internal class QualitySession {
    private var started = false
    private var liteProven = false

    @Volatile
    var current = Tier.STATIC
        private set

    @Synchronized
    fun start(proof: FrameProof, read: () -> DisplayHints?) {
        if (started) return
        started = true
        if (!proof.lite && !proof.full) return
        liteProven = proof.lite
        current = displayOption(read)?.supported(proof) ?: Tier.STATIC
    }

    @Synchronized
    fun missedBudget(measured: Tier) {
        if (measured != current) return
        current = if (measured == Tier.FULL && liteProven) Tier.LITE else Tier.STATIC
    }

    fun effective(visible: Boolean, reducedMotion: Boolean): Tier =
        if (visible && !reducedMotion) current else Tier.STATIC
}
