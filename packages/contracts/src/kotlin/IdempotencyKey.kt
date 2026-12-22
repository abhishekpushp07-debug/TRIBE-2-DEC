// Generated from openapi.json by npm run contract:gen.
package dev.tribe.contracts

private val keyAlphabet = Regex("^[A-Za-z0-9_-]+$")

fun isIdempotencyKey(value: String?): Boolean =
    value != null && value.length in 8..128 && keyAlphabet.matches(value)
