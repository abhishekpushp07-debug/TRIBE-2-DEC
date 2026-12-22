package dev.tribe.app.channel

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val channelStates: List<Shown> = listOf(
    statesOf(Screen.Channel("asha")) { ChannelPage(it) },
).flatten()
