package dev.tribe.app.feed

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val feedStates: List<Shown> = listOf(
    statesOf(Screen.Swipe) { SwipePage(it) },
    statesOf(Screen.Following) { FollowingPage(it) },
    statesOf(Screen.FirstChoices) { FirstChoicesPage(it) },
).flatten()
