package fat

interface FeedRepository {
    fun load(): List<String>
}

class FeedRepositoryImpl : FeedRepository {
    override fun load(): List<String> = listOf("a")
}

interface Clock {
    fun now(): Long
}

class SystemClock : Clock {
    override fun now(): Long = System.currentTimeMillis()
}

object FixedClock : Clock {
    override fun now(): Long = 0L
}

sealed interface Payment {
    data object Cash : Payment
    data class Card(val last4: String) : Payment
}

data class FeedUiState(val isLoading: Boolean, val error: String?, val items: List<String>)

data class PlayerState(val isPlaying: Boolean, val isBuffering: Boolean, val title: String)

fun explicitAny(x: Any): Any = x

fun inferredAny(x: Int) = if (x > 0) x else "s"
