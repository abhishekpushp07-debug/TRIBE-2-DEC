package dev.tribe.app.offline

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val offlineStates: List<Shown> = listOf(
    statesOf(Screen.Download("d1")) { DownloadPage(it) },
).flatten()
