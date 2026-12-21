// Generated from openapi.json by npm run contract:gen.
package dev.tribe.contracts

class HealthResponse(
    val status: Int,
    val mediaType: String,
    val fields: Map<String, *>,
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
        if (fields["status"] != response.status) return HealthResult.Invalid
        return HealthResult.Problem(
            fields["type"] as? String ?: return HealthResult.Invalid,
            fields["title"] as? String ?: return HealthResult.Invalid,
            fields["status"] as? Int ?: return HealthResult.Invalid,
            fields["code"] as? String ?: return HealthResult.Invalid,
            fields["correlationId"] as? String ?: return HealthResult.Invalid,
        )
    }
}
