package dev.tribe.app.cast

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val castStates: List<Shown> = listOf(
    statesOf(Screen.Cast) { CastPage(it) },
).flatten()
