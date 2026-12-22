package dev.tribe.app.glass

import android.view.HapticFeedbackConstants
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FeedbackTest {
    @Test
    fun selectionIsAvailableOnEverySupportedSdk() {
        for (sdk in 26..37) {
            assertEquals(HapticFeedbackConstants.CLOCK_TICK, Feedback.SELECTION.effect(sdk))
        }
    }

    @Test
    fun confirmAndRejectStartAtAndroidEleven() {
        for (sdk in 26..29) {
            assertNull(Feedback.STEP_COMPLETE.effect(sdk))
            assertNull(Feedback.INCOMPLETE_SLIDE.effect(sdk))
        }
        for (sdk in 30..37) {
            assertEquals(HapticFeedbackConstants.CONFIRM, Feedback.STEP_COMPLETE.effect(sdk))
            assertEquals(HapticFeedbackConstants.REJECT, Feedback.INCOMPLETE_SLIDE.effect(sdk))
        }
    }
}
