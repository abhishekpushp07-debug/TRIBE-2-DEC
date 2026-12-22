package dev.tribe.app.glass

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FeedStateTest {
    @Test
    fun tabsOrderAllThreeEntriesExactlyOnce() {
        val feed = FeedState()
        assertEquals(FeedTab.FOR_YOU, feed.tab)
        assertEquals(listOf(FeedItem.LESSON, FeedItem.EPISODE, FeedItem.CLUB), feed.tab.items)
        val latest = feed.copy(tab = FeedTab.LATEST)
        assertEquals(listOf(FeedItem.EPISODE, FeedItem.CLUB, FeedItem.LESSON), latest.tab.items)
        assertEquals(feed, latest.copy(tab = FeedTab.FOR_YOU))
    }

    @Test
    fun episodeLikeFollowsTheEpisodeAndCanBeUndone() {
        val feed = FeedState()
        assertFalse(feed.episodeLiked)
        assertEquals(128, feed.episodeLikes)
        val liked = feed.copy(episodeLiked = true).copy(tab = FeedTab.LATEST)
        assertTrue(liked.episodeLiked)
        assertEquals(129, liked.episodeLikes)
        assertEquals(129, liked.copy(episodeLiked = true).episodeLikes)
        assertEquals(feed, liked.copy(episodeLiked = false, tab = FeedTab.FOR_YOU))
        assertEquals(128, FeedState().episodeLikes)
    }
}
