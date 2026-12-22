package dev.tribe.app.search

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val searchStates: List<Shown> = listOf(
    statesOf(Screen.Search(null)) { SearchPage(it) },
).flatten()
