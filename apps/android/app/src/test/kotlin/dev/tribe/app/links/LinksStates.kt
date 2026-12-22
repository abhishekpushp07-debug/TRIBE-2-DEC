package dev.tribe.app.links

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val linksStates: List<Shown> = listOf(
    statesOf(Screen.Link("k3v9x2")) { LinkPage(it) },
).flatten()
