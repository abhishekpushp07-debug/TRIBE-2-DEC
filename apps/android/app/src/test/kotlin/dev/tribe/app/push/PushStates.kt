package dev.tribe.app.push

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val pushStates: List<Shown> = listOf(
    statesOf(Screen.Inbox) { InboxPage(it) },
    statesOf(Screen.AlertChoices) { AlertChoicesPage(it) },
).flatten()
