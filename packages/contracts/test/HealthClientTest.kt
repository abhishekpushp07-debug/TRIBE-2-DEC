package dev.tribe.contracts

private suspend fun evaluate(
    status: Int,
    mediaType: String,
    fields: Map<String, *>,
    retryAfter: String? = null,
): HealthResult {
    val client = HealthClient { path ->
        check(path == "/api/health")
        HealthResponse(status, mediaType, fields, retryAfter)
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
    val problem = evaluate(503, media, body, "5")
    check(problem is HealthResult.Problem && problem.code == "DB_UNAVAILABLE")
    check(problem.status == 503 && problem.correlationId == "request-a")
    check(problem.retryAfterSeconds == 5)
    val padded = evaluate(503, media, body, " \t005 ")
    check(padded is HealthResult.Problem && padded.retryAfterSeconds == 5)
    for (delay in listOf(null, "", "0", "6", "+5", "-5", "5.0", "5, 5", "5\n", "५", "4294967301")) {
        check(evaluate(503, media, body, delay) === HealthResult.Invalid)
    }
    val limited = evaluate(429, media, body + mapOf("status" to 429, "code" to "RATE_LIMITED"))
    check(limited is HealthResult.Problem && limited.retryAfterSeconds == null)
    check(evaluate(503, "application/json", body, "5") === HealthResult.Invalid)
    check(evaluate(429, media, body) === HealthResult.Invalid)
    check(evaluate(500, media, body + ("status" to 500)) === HealthResult.Invalid)
    check(evaluate(503, media, body + ("status" to "503"), "5") === HealthResult.Invalid)
    check(evaluate(503, media, body + ("code" to true), "5") === HealthResult.Invalid)
    for (key in body.keys) check(evaluate(503, media, body - key, "5") === HealthResult.Invalid)
}

private suspend fun apiReply(args: Array<String>) {
    check(args.size == 8)
    val fields = mapOf(
        "type" to args[3], "title" to args[4], "status" to args[5].toInt(),
        "code" to args[6], "correlationId" to args[7],
    )
    val problem = evaluate(args[0].toInt(), args[1], fields, args[2])
    check(problem is HealthResult.Problem && problem.status == 503)
    check(problem.code == "DB_UNAVAILABLE" && problem.retryAfterSeconds == 5)
    println("API 503 decoded with the required five-second delay")
}

suspend fun main(args: Array<String>) {
    if (args.isNotEmpty()) apiReply(args)
    readyChecks()
    problemChecks()
    println("Readiness and problem responses passed")
}
