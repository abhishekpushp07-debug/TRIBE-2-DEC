package dev.tribe.contracts

import java.util.UUID

/** Names one wish of a person. Keep it beside the draft and send it with every try: the server does the work once. */
@JvmInline
value class RetryKey(val text: String) {
    init {
        require(isIdempotencyKey(text)) { "not a retry key" }
    }

    companion object {
        fun fresh(): RetryKey = RetryKey(UUID.randomUUID().toString())
    }
}
