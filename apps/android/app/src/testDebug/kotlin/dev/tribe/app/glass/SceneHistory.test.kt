package dev.tribe.app.glass

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SceneHistoryTest {
    @Test
    fun exitsFromClassAndKeepsTheLastSceneForBack() {
        val root = SceneHistory()
        assertEquals(Scene.CLASS, root.current)
        assertFalse(root.canGoBack)
        assertEquals(root, root.back())
        for (target in Scene.entries) {
            val shown = root.open(target)
            assertEquals(target, shown.current)
            assertEquals(shown, shown.open(target))
            assertEquals(root, shown.back())
            assertEquals(target != Scene.CLASS, shown.canGoBack)
        }
    }

    @Test
    fun lessonFromFeedReturnsToFeedAndDeepStacksStayBounded() {
        val feed = SceneHistory().open(Scene.FEED)
        assertEquals(feed, feed.open(Scene.CLASS).back())
        assertEquals(feed, feed.open(Scene.PLAYER).open(Scene.PAYWALL).back().back())
        var stack = SceneHistory()
        repeat(300) { stack = stack.open(Scene.entries[it % Scene.entries.size]) }
        assertTrue(stack.canGoBack)
        assertEquals(Scene.PAYWALL, stack.current)
        repeat(Scene.entries.size) { stack = stack.back() }
        assertFalse(stack.canGoBack)
        assertEquals(Scene.CLASS, stack.current)
    }
}
