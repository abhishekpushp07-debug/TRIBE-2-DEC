package dev.tribe.app.glass

internal enum class UploadStage { ACTIVE, PAUSED, COMPLETE }

internal data class UploadProgress(val total: Long, val confirmed: Long = 0, private val paused: Boolean = false) {
    init {
        // Keep the whole percentage exact, even one byte from completion.
        require(total in 1..Long.MAX_VALUE / 100 && confirmed in 0..total)
        require(!paused || confirmed < total)
    }

    val percent = (confirmed * 100 / total).toInt()
    val stage = when {
        confirmed == total -> UploadStage.COMPLETE
        paused -> UploadStage.PAUSED
        else -> UploadStage.ACTIVE
    }

    fun pause() = if (stage == UploadStage.ACTIVE) copy(paused = true) else this
    fun resume() = copy(paused = false)

    // Absolute offsets make a repeated acknowledgement harmless.
    fun confirm(offset: Long): UploadProgress =
        if (!paused && offset > confirmed && offset <= total) copy(confirmed = offset) else this
}
