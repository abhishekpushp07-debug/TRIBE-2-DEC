package dev.tribe.app.home

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val homeStates: List<Shown> = listOf(
    statesOf(Screen.Home) { HomePage(it) },
    statesOf(Screen.Shelf("new", null)) { ShelfPage(it) },
).flatten()
