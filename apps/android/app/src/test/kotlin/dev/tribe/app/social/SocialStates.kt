package dev.tribe.app.social

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val socialStates: List<Shown> = listOf(
    statesOf(Screen.Follows) { FollowsPage(it) },
    statesOf(Screen.Premiere("e1")) { PremierePage(it) },
).flatten()
