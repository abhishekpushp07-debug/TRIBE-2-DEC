package dev.tribe.contracts

fun main() {
    check(isIdempotencyKey("Aa39_-cz"))
    check(isIdempotencyKey("x".repeat(128)))
    for (value in listOf(
        null, "", "x".repeat(7), "x".repeat(129), " abcdefgh", "abcdefgh ",
        "abcdefgh\n", "abcdefgh,xyz", "नमस्ते-०१", "abcdefgh/xyz",
    )) {
        check(!isIdempotencyKey(value))
    }
    println("Kotlin command header boundaries and invalid inputs passed")
}
