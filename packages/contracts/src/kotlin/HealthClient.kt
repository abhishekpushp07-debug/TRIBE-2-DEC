// Generated from openapi.json by npm run contract:gen.
package dev.tribe.contracts

class HealthResponse(
    val status: Int,
    val mediaType: String,
    val fields: Map<String, *>,
    val retryAfter: String? = null,
)

sealed interface HealthResult {
    object Ready : HealthResult
    object Invalid : HealthResult
    class Problem(
        val type: String,
        val title: String,
        val status: Int,
        val code: String,
        val correlationId: String,
        val retryAfterSeconds: Int? = null,
    ) : HealthResult
}

class HealthClient(private val get: suspend (path: String) -> HealthResponse) {
    suspend fun getHealth(): HealthResult {
        val response = get("/api/health")
        val media = response.mediaType.substringBefore(';').trim().lowercase()
        val fields = response.fields
        return when (response.status) {
            200 -> if (media == "application/json" && fields.size == 2 &&
                fields["ok"] == true && fields["db"] == true
            ) HealthResult.Ready else HealthResult.Invalid
            429, 503 -> if (media == "application/problem+json") {
                problem(response)
            } else HealthResult.Invalid
            else -> HealthResult.Invalid
        }
    }

    private fun problem(response: HealthResponse): HealthResult {
        val fields = response.fields
        if ((fields["status"] as? Int) != response.status) return HealthResult.Invalid
        var retryAfterSeconds: Int? = null
        if (response.status == 503) {
            if (response.retryAfter?.trim(' ', '\t')?.trimStart('0') != "5") {
                return HealthResult.Invalid
            }
            retryAfterSeconds = 5
        }
        return HealthResult.Problem(
            fields["type"] as? String ?: return HealthResult.Invalid,
            fields["title"] as? String ?: return HealthResult.Invalid,
            response.status,
            fields["code"] as? String ?: return HealthResult.Invalid,
            fields["correlationId"] as? String ?: return HealthResult.Invalid,
            retryAfterSeconds,
        )
    }
}
