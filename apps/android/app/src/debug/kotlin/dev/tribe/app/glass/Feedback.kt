package dev.tribe.app.glass

import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View

/** Only explicit actions request feedback. A silent device still completes the same action. */
internal enum class Feedback {
    SELECTION, STEP_COMPLETE, INCOMPLETE_SLIDE;

    fun effect(sdk: Int): Int? = when (this) {
        SELECTION -> HapticFeedbackConstants.CLOCK_TICK
        STEP_COMPLETE -> if (sdk >= 30) HapticFeedbackConstants.CONFIRM else null
        INCOMPLETE_SLIDE -> if (sdk >= 30) HapticFeedbackConstants.REJECT else null
    }
}

internal fun View.signal(feedback: Feedback) {
    val effect = feedback.effect(Build.VERSION.SDK_INT) ?: return
    performHapticFeedback(effect)
}
