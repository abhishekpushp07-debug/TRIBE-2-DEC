package dev.tribe.contracts

/** What a call came back with. There is no fourth case, so a screen that handles these three is complete. */
sealed interface Answer<out T> {
    data class Value<out T>(val value: T) : Answer<T>

    /**
     * The server refused or failed. Show the app's own sentence for [code]; the server's title is English and is
     * not offered here.
     */
    class Problem internal constructor(
        val status: Int,
        private val said: Map<String, Json>,
        val retryAfterSeconds: Long? = null,
        /**
         * An earlier try of this call got no answer and may have been done. A write that now meets "changed" or
         * "not found" may be meeting its own work: read the thing again before telling the person.
         */
        val repeated: Boolean = false,
    ) : Answer<Nothing> {
        /** UNKNOWN for a code that came after this app. */
        val code: ProblemCode
            get() = word("code").let { said -> ProblemCode.entries.find { it.name == said } } ?: ProblemCode.UNKNOWN

        /** Why a drama is gone, or why a session ended. */
        val reason: String? get() = word("reason")

        /** The fields that the server did not take. */
        val issues: List<Issue>
            get() = (said["issues"] as? Json.Items)?.values.orEmpty().mapNotNull(::issue)

        /** What this problem tells beyond every other one, for example when a locked PIN opens. */
        val extra: Map<String, Json> get() = said - NAMED

        override fun toString(): String = "Problem($status, $code)"

        internal fun json(): Json = Json.Fields(said)

        private fun word(name: String): String? = (said[name] as? Json.Text)?.value
    }

    /** No answer came, after every repeat that was safe. */
    data class NoNetwork(
        /** The server may have done it all the same: look before a new wish, or send the same retry key again. */
        val mayBeDone: Boolean,
    ) : Answer<Nothing>
}

data class Issue(val path: String, val code: String)

private val NAMED = setOf("type", "title", "status", "code", "reason", "issues")

private fun issue(json: Json): Issue? {
    val fields = (json as? Json.Fields)?.values ?: return null
    val path = fields["path"] as? Json.Text ?: return null
    return Issue(path.value, (fields["code"] as? Json.Text)?.value.orEmpty())
}
