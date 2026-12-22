package dev.tribe.app.shell

import dev.tribe.app.R
import dev.tribe.contracts.Answer
import dev.tribe.contracts.Json
import dev.tribe.contracts.ProblemCode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

class FailureTest {
    private fun problem(status: Int, code: String) = Answer.Problem(
        status,
        mapOf("title" to Json.Text("Too many requests"), "code" to Json.Text(code)),
    )

    private fun checkProblem(expected: Int, status: Int, code: String) {
        val failed = ScreenState.Failed.problem(problem(status, code))
        assertEquals(expected, failed.text)
        assertNull(failed.retry)
    }

    @Test
    fun aCodeGivesItsOwnSentenceWithoutReplayingCommands() {
        checkProblem(R.string.problem_rate_limited, 429, "RATE_LIMITED")
        checkProblem(R.string.problem_db_unavailable, 503, "DB_UNAVAILABLE")
        checkProblem(R.string.problem_not_authenticated, 401, "NOT_AUTHENTICATED")
        checkProblem(R.string.problem_session_expired, 401, "SESSION_EXPIRED")
        checkProblem(R.string.problem_forbidden, 403, "FORBIDDEN")
    }

    @Test
    fun aCodeThatCameAfterTheAppIsGenericAndTransportIsSeparate() {
        for (code in listOf("", "NOT_AUTHENTICATED ", "NOT_AUTHENTICATED\nother", "FUTURE_CODE", "UNKNOWN")) {
            checkProblem(R.string.problem_generic, 401, code)
        }
        val network = ScreenState.Failed.network()
        assertEquals(R.string.problem_network, network.text)
        assertNull(network.retry)
    }

    @Test
    fun theTitleOfTheServerIsNotOffered() {
        val problem = problem(429, "RATE_LIMITED")
        assertEquals(ProblemCode.RATE_LIMITED, problem.code)
        assertFalse("title" in problem.extra)
        assertEquals("Problem(429, RATE_LIMITED)", problem.toString())
    }

    @Test
    fun localInitializationStillOffersAnExplicitRetry() {
        var attempts = 0
        val failed = ScreenState.Failed { attempts++ }
        assertEquals(R.string.failed, failed.text)
        assertEquals(0, attempts)
        checkNotNull(failed.retry).invoke()
        assertEquals(1, attempts)
    }
}
