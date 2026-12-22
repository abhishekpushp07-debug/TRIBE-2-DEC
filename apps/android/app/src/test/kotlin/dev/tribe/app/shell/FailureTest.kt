package dev.tribe.app.shell

import dev.tribe.app.R
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FailureTest {
    private fun checkProblem(expected: Int, status: Int, code: String) {
        val failed = ScreenState.Failed.problem(status, code)
        assertEquals(expected, failed.text)
        assertNull(failed.retry)
    }

    @Test
    fun healthRequiresMatchingStatusAndCode() {
        checkProblem(R.string.problem_limit, 429, "RATE_LIMITED")
        checkProblem(R.string.problem_unavailable, 503, "DB_UNAVAILABLE")
        checkProblem(R.string.problem_unavailable, 503, "SHUTTING_DOWN")
        checkProblem(R.string.problem_generic, 429, "DB_UNAVAILABLE")
        checkProblem(R.string.problem_generic, 503, "RATE_LIMITED")
    }

    @Test
    fun recognizedProblemsGiveLocalMessagesWithoutReplayingCommands() {
        checkProblem(R.string.problem_sign_in, 401, "NOT_AUTHENTICATED")
        checkProblem(R.string.problem_sign_in, 401, "SESSION_EXPIRED")
        checkProblem(R.string.problem_forbidden, 403, "FORBIDDEN")
        checkProblem(R.string.problem_missing, 404, "NOT_FOUND")
        checkProblem(R.string.problem_invalid, 400, "VALIDATION_FAILED")
        checkProblem(R.string.problem_size, 413, "BODY_TOO_LARGE")
        checkProblem(R.string.problem_size, 413, "PAYLOAD_TOO_LARGE")
    }

    @Test
    fun unexpectedResponsesAreGenericAndTransportIsSeparate() {
        for (code in listOf("", "NOT_AUTHENTICATED ", "NOT_AUTHENTICATED\nother", "untrusted detail")) {
            checkProblem(R.string.problem_generic, 401, code)
        }
        checkProblem(R.string.problem_generic, 200, "FORBIDDEN")
        checkProblem(R.string.problem_generic, 500, "FUTURE_CODE")
        val invalid = ScreenState.Failed.invalidResponse()
        val network = ScreenState.Failed.network()
        assertEquals(R.string.problem_generic, invalid.text)
        assertEquals(R.string.problem_network, network.text)
        assertNull(invalid.retry)
        assertNull(network.retry)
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
