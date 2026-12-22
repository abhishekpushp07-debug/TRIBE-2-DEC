package dev.tribe.app.ui

import android.content.res.Resources
import androidx.test.core.app.ApplicationProvider
import java.time.Instant
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class WordsTest {
    private val english = resources("en")
    private val hindi = resources("hi")

    private fun resources(language: String): Resources {
        val app = ApplicationProvider.getApplicationContext<android.app.Application>()
        val wanted = android.content.res.Configuration(app.resources.configuration)
        wanted.setLocale(Locale.forLanguageTag(language))
        return app.createConfigurationContext(wanted).resources
    }

    @Test
    fun aCountNeverSaysMoreThanThereIs() {
        val said = mapOf(
            0L to "0", 999L to "999", 1_000L to "1K", 1_290L to "1.2K", 99_999L to "99K",
            100_000L to "1 lakh", 349_999L to "3.4 lakh", 9_999_999L to "99 lakh", 52_000_000L to "5.2 crore",
        )
        assertEquals(said, said.mapValues { english.count(it.key) })
        assertEquals("3.4 लाख", hindi.count(349_999))
    }

    @Test
    fun aTimeIsSaidInTheLanguageOfTheApp() {
        val now = Instant.parse("2026-12-22T12:00:00Z")
        assertEquals("5 minutes ago", english.ago(now.minusSeconds(300), now))
        assertEquals("5 मिनट पहले", hindi.ago(now.minusSeconds(300), now))
        assertEquals("3 days ago", english.ago(now.minusSeconds(3 * 86_400), now))
        assertEquals("just now", english.ago(now.plusSeconds(40), now))
    }

    @Test
    fun aLengthAndAPlaceAreShort() {
        assertEquals("1:05", place(65_400))
        assertEquals("2 min", english.length(95_000))
        assertEquals("45 s", english.length(45_000))
        assertEquals("2 मिनट", hindi.length(95_000))
    }
}
