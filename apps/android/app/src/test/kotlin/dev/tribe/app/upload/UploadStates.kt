package dev.tribe.app.upload

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val uploadStates: List<Shown> = listOf(
    statesOf(Screen.Upload) { UploadPage(it) },
    statesOf(Screen.UploadQueue) { UploadQueuePage(it) },
).flatten()
