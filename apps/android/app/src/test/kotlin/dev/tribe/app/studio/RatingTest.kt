package dev.tribe.app.studio

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

/** VD-110.07: the phone works the rating out itself, and gets what the server gets. */
class RatingTest {
    /** The server's own 50 cases (packages/validators/test/rating.json), one to a line. */
    private val line =
        Regex(""""en":"(.*?)".*"answers":\[(.*?)],"rating":(?:null|"(\w+)"),"reasons":\[(.*?)]""")
    private val cases = File("../../../packages/validators/test/rating.json")
        .readLines()
        .mapNotNull { line.find(it)?.groupValues }

    @Test
    fun theFiftyWrittenCasesGetTheServersRatingAndReasons() {
        assertEquals(50, cases.size)
        val told = cases.map { (_, story, answers) -> story to ratingOf(answers.split(',').map(String::toInt)) }
        val written = cases.map { (_, story, _, rating, reasons) ->
            val codes = Regex("""\w+""").findAll(reasons).map { Reason.valueOf(it.value.uppercase()) }.toList()
            story to if (rating.isEmpty()) Rated.NotHere(codes) else Rated.Shown(Rating.valueOf(rating), codes)
        }
        written.zip(told).forEach { (expected, got) -> assertEquals(expected, got) }
    }

    @Test
    fun anAnswerMoreLessOrBeyondTheLastOneIsNoForm() {
        val wrong = listOf(List(6) { 0 }, List(8) { 0 }, List(6) { 0 } + 5, List(6) { 0 } + -1)
        wrong.forEach { answers -> assertThrows(IllegalArgumentException::class.java) { ratingOf(answers) } }
    }
}
