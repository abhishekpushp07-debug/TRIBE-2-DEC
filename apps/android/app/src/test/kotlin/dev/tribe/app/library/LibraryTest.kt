package dev.tribe.app.library

import dev.tribe.app.kit.AppRule
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class LibraryTest {
    @get:Rule internal val app = AppRule()

    @Test
    fun everyScreenOfThisFolderHoldsInEveryState() = app.holds(libraryStates)
}
