package dev.tribe.spike.shared

/** Common Kotlin, shared later with iOS through Compose Multiplatform (CLAUDE.md section 3). */
object Greeting {
    fun text(hindi: Boolean): String = if (hindi) "नमस्ते, Tribe" else "Hello, Tribe"
}
