package dev.tribe.app.drama

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val dramaStates: List<Shown> = listOf(
    statesOf(Screen.Drama("d1")) { DramaPage(it) },
).flatten()
