package dev.tribe.contracts

private suspend fun evaluate(
    status: Int,
    mediaType: String,
    fields: Map<String, *>,
): HealthResult {
    val client = HealthClient { path ->
        check(path == "/api/health")
        HealthResponse(status, mediaType, fields)
    }
    return client.getHealth()
}

private suspend fun readyChecks() {
    val media = "application/json"
    val body = mapOf("ok" to true, "db" to true)
    check(evaluate(200, "APPLICATION/JSON; charset=utf-8", body) === HealthResult.Ready)
    for (candidate in listOf(
        body - "db",
        body - "ok",
        body + ("db" to "true"),
        body + ("db" to false),
        body + ("ok" to false),
        body + ("extra" to true),
    )) {
        check(evaluate(200, media, candidate) === HealthResult.Invalid)
    }
    check(evaluate(201, media, body) === HealthResult.Invalid)
    check(evaluate(200, "text/plain", body) === HealthResult.Invalid)
}

private suspend fun problemChecks() {
    val media = "application/problem+json"
    val body = mapOf(
        "code" to "DB_UNAVAILABLE",
        "status" to 503,
        "type" to "about:blank",
        "title" to "Database unavailable",
        "correlationId" to "request-a",
    )
    val problem = evaluate(503, media, body)
    check(problem is HealthResult.Problem && problem.code == "DB_UNAVAILABLE")
    check(problem.status == 503 && problem.correlationId == "request-a")
    check(evaluate(429, media, body + ("status" to 429)) is HealthResult.Problem)
    check(evaluate(503, "application/json", body) === HealthResult.Invalid)
    check(evaluate(429, media, body) === HealthResult.Invalid)
    check(evaluate(500, media, body + ("status" to 500)) === HealthResult.Invalid)
    check(evaluate(503, media, body + ("status" to "503")) === HealthResult.Invalid)
    check(evaluate(503, media, body + ("code" to true)) === HealthResult.Invalid)
    for (key in body.keys) check(evaluate(503, media, body - key) === HealthResult.Invalid)
}

suspend fun main() {
    readyChecks()
    problemChecks()
    println("Readiness and problem responses passed")
}
