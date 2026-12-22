package dev.tribe.app.glass

/** Purely local. The two earlier exercises belong to the demo and cannot be undone. */
@ConsistentCopyVisibility
internal data class Lesson private constructor(val completed: Int, val practicing: Boolean) {
    constructor() : this(2, false)

    val total: Int get() = 5
    val done: Boolean get() = completed == total

    fun start() = if (done) this else copy(practicing = true)
    fun close() = copy(practicing = false)
    fun finish() = if (practicing) Lesson(completed + 1, false) else this
    fun undo() = if (completed > 2 && !practicing) Lesson(completed - 1, false) else this
    fun reset() = Lesson()
}
