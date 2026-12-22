package dev.tribe.app.net

import dev.tribe.app.Fault
import dev.tribe.app.GoneReason
import dev.tribe.app.R
import dev.tribe.app.ui.text
import dev.tribe.contracts.Answer
import dev.tribe.contracts.Json
import dev.tribe.contracts.ProblemCode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class FaultsTest {
    private fun problem(status: Int, code: String, after: Long? = null, reason: String? = null) = Answer.Problem(
        status,
        mapOf("title" to Json.Text("A sentence of the server"), "code" to Json.Text(code)) +
            listOfNotNull(reason?.let { "reason" to Json.Text(it) }),
        after,
    )

    private fun says(text: Int, problem: Answer.Problem) = assertEquals(text, problem.fault().text())

    @Test
    fun aCodeGivesItsOwnSentence() {
        says(R.string.problem_not_authenticated, problem(401, "NOT_AUTHENTICATED"))
        says(R.string.problem_session_expired, problem(401, "SESSION_EXPIRED"))
        says(R.string.problem_forbidden, problem(403, "FORBIDDEN"))
    }

    @Test
    fun aCodeThatCameAfterTheAppIsGeneric() {
        for (code in listOf("", "NOT_AUTHENTICATED ", "FUTURE_CODE", "UNKNOWN")) {
            says(R.string.ui_fault_unknown, problem(401, code))
        }
    }

    @Test
    fun aFullServerIsBusyForAsLongAsItSays() {
        assertEquals(Fault.Busy(40), problem(503, "DB_UNAVAILABLE", 40).fault())
        assertEquals(R.string.ui_fault_busy, Fault.Busy(40).text())
    }

    @Test
    fun whoAskedTooOftenIsNotToldThatManyPeopleAreHere() {
        val fault = problem(429, "RATE_LIMITED", 9).fault()
        assertEquals(Fault.Busy(9, often = true), fault)
        assertEquals(R.string.problem_rate_limited, fault.text())
    }

    @Test
    fun aDramaThatWasTakenDownSaysWhy() {
        assertEquals(Fault.Gone(GoneReason.LEGAL), problem(410, "GONE", reason = "legal").fault())
        assertEquals(Fault.Gone(GoneReason.UNAVAILABLE), problem(410, "GONE", reason = "a new word").fault())
    }

    @Test
    fun theSentenceOfTheServerIsNeverShown() {
        val problem = problem(429, "RATE_LIMITED")
        assertEquals(ProblemCode.RATE_LIMITED, problem.code)
        assertFalse("title" in problem.extra)
        assertEquals("Problem(429, RATE_LIMITED)", problem.toString())
    }
}
