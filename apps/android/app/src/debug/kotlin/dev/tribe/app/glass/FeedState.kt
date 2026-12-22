package dev.tribe.app.glass

internal enum class FeedItem { LESSON, EPISODE, CLUB }

internal enum class FeedTab(val items: List<FeedItem>) {
    FOR_YOU(listOf(FeedItem.LESSON, FeedItem.EPISODE, FeedItem.CLUB)),
    LATEST(listOf(FeedItem.EPISODE, FeedItem.CLUB, FeedItem.LESSON)),
}

internal data class FeedState(
    val tab: FeedTab = FeedTab.FOR_YOU,
    val episodeLiked: Boolean = false,
) {
    val episodeLikes: Int get() = if (episodeLiked) 129 else 128
}
