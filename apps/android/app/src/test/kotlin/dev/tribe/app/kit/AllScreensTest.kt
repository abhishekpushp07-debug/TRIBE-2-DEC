package dev.tribe.app.kit

import dev.tribe.app.Screen
import org.junit.Assert.assertEquals
import org.junit.Test

class AllScreensTest {
    @Test
    fun everyPlaceOfTheAppIsInTheTableWithItsFiveStates() {
        val places = Screen::class.java.declaredClasses.filter { Screen::class.java.isAssignableFrom(it) }
        val shown = ALL_SCREENS.groupBy({ it.screen.javaClass }, { it.state })
        assertEquals(emptyList<String>(), places.filter { it !in shown }.map { it.simpleName })
        val five = setOf("loading", "ready", "empty", "failed", "gone")
        assertEquals(emptyList<String>(), shown.filterValues { !it.containsAll(five) }.keys.map { it.simpleName })
    }

    @Test
    fun everyPlaceIsOneLineOfTextAndComesBackFromIt() {
        val odd = listOf(Screen.Search("50% off / आँगन?"), Screen.Shelf("new", null), Screen.Report("drama", "a/b"))
        for (screen in ALL_SCREENS.map { it.screen } + odd) assertEquals(screen, Screen.of(screen.line))
        for (line in listOf("", "unknown/1", "drama", "search/%zz")) {
            assertEquals(line, null, Screen.of(line).takeUnless { it is Screen.Search && it.words == null })
        }
    }
}
