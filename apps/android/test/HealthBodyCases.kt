package dev.tribe.app.shell

import dev.tribe.app.R
import dev.tribe.contracts.HealthClient
import dev.tribe.contracts.HealthResponse
import dev.tribe.contracts.HealthResult

// Run inside an Android test with the generated P002 client on the test classpath.
internal suspend fun checkHealthBodies() {
    checkReadiness()
    checkSyntax()
    checkLimit()
    checkProblems()
    checkInvalidProblems()
}

private const val READY = """{"ok":true,"db":true}"""
private const val PROBLEM = "application/problem+json"

private suspend fun readHealth(bytes: ByteArray, status: Int = 200, retry: String? = null) =
    HealthClient { path ->
        check(path == "/api/health")
        val media = if (status == 200) "application/json; charset=utf-8" else PROBLEM
        HealthResponse(status, media, healthFields(bytes), retry)
    }.getHealth()

private fun invalid(result: HealthResult) {
    check(result === HealthResult.Invalid)
    val state = ScreenState.Failed.invalidResponse()
    check(state.text == R.string.problem_generic && state.retry == null)
}

private suspend fun checkReadiness() {
    for (body in listOf(READY, " \n$READY\t", """{"db":true,"\u006fk":true}""")) {
        check(readHealth(body.encodeToByteArray()) === HealthResult.Ready)
    }
    for (body in listOf(
        """{"ok":"true","db":true}""",
        """{"ok":true,"db":"true"}""",
        """{"ok":true,"db":false}""",
        """{"ok":true,"db":[true]}""",
        """{"ok":true,"db":true,"extra":null}""",
        """{"ok":true,"db":true,"extra":{}}""",
    )) {
        invalid(readHealth(body.encodeToByteArray()))
    }
}

private suspend fun checkSyntax() {
    val malformed = listOf(
        "", "null", "[$READY]", READY.dropLast(1), "$READY {}", "$READY true", "$READY!",
        """{"ok":false,"ok":true,"db":true}""",
        """{"ok":true,"db":true,"\u0064b":true}""",
        """{"ok":TRUE,"db":true}""",
        """{"ok":true,"db":tRuE}""",
        """{"\ok":true,"db":true}""",
        """{"\u+06fk":true,"db":true}""",
        """{"\u00٦fk":true,"db":true}""",
        """{"\u006Ｆk":true,"db":true}""",
        """{"\u00Gfk":true,"db":true}""",
    )
    for ((index, body) in malformed.withIndex()) {
        val bytes = body.encodeToByteArray()
        check(healthFields(bytes).isEmpty()) { "Invalid document $index returned fields" }
        invalid(readHealth(bytes))
    }
}

private suspend fun checkLimit() {
    val bytes = READY.padEnd(16_384).encodeToByteArray()
    check(readHealth(bytes) === HealthResult.Ready)
    invalid(readHealth(bytes + 32.toByte()))
    val localized = problem("429", "RATE_LIMITED").encodeToByteArray()
    val full = localized + ByteArray(16_384 - localized.size) { 32 }
    check(readHealth(full, 429) is HealthResult.Problem)
    invalid(readHealth(full + 32.toByte(), 429))
}

private fun problem(status: String, code: String) = """
    {
        "type":"about:blank","title":"प्रतीक्षा TRUE","status":$status,
        "code":"$code","correlationId":"synthetic-reference",
        "extra":{"status":500,"hints":[0.5,1E+2,-1.25e-5,false,null,{"text":"\/\"\\u+06f"}]}
    }
""".trimIndent()

private suspend fun checkProblems() {
    for ((status, code, text) in listOf(
        Triple(503, "DB_UNAVAILABLE", R.string.problem_unavailable),
        Triple(503, "SHUTTING_DOWN", R.string.problem_unavailable),
        Triple(429, "RATE_LIMITED", R.string.problem_limit),
        Triple(429, "DB_UNAVAILABLE", R.string.problem_generic),
    )) {
        val bytes = problem(status.toString(), code).encodeToByteArray()
        val fields = healthFields(bytes)
        check("extra" in fields && fields["extra"] == null)
        val retry = if (status == 503) 5 else null
        val result = readHealth(bytes, status, retry?.toString())
        check(result is HealthResult.Problem)
        check(result.status == status && result.code == code && result.retryAfterSeconds == retry)
        check(result.correlationId == "synthetic-reference")
        check(result.title == "प्रतीक्षा TRUE")
        val state = ScreenState.Failed.problem(result.status, result.code)
        check(state.text == text && state.retry == null)
    }
}

private suspend fun checkInvalidProblems() {
    val body = problem("503", "DB_UNAVAILABLE")
    for (token in listOf("\"503\"", "503.0", "503.1", "503e0", "5.03E2", "429", "4294967799")) {
        invalid(readHealth(problem(token, "DB_UNAVAILABLE").encodeToByteArray(), 503, "5"))
    }
    for (token in listOf("503.", "503.e2", "FaLsE", "NULL", "\"\\q\"", "\"line\nbreak\"")) {
        val bytes = body.replace("false", token).encodeToByteArray()
        check(healthFields(bytes).isEmpty())
        invalid(readHealth(bytes, 503, "5"))
    }
    val bytes = body.encodeToByteArray()
    invalid(readHealth(bytes, 503))
    invalid(readHealth(bytes, 503, "4"))
    invalid(readHealth(bytes, 429))
    bytes[bytes.indexOf('T'.code.toByte())] = 0xff.toByte()
    check(healthFields(bytes).isEmpty())
    invalid(readHealth(bytes, 503, "5"))
}
