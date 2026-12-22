package dev.tribe.app.comments

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val commentsStates: List<Shown> = listOf(
    statesOf(Screen.Comments("e1")) { CommentsPage(it) },
).flatten()
