package dev.tribe.app.feed

import dev.tribe.app.kit.AppRule
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class FeedTest {
    @get:Rule internal val app = AppRule()

    @Test
    fun everyScreenOfThisFolderHoldsInEveryState() = app.holds(feedStates)
}
