package dev.tribe.app.shell

import dev.tribe.app.player.PlayerSlots

/** Who draws what on the player page: one line for each part, from top to bottom. */
internal val PLAYER_PARTS = PlayerSlots(
    rail = listOf(),
    line = listOf(),
    end = listOf(),
    shut = listOf(),
)
