package dev.tribe.app.glass

/** These states describe an on-screen demo. They never represent an entitlement. */
internal enum class ClubState {
    OPEN, JOINING, JOINED;

    fun join() = if (this == OPEN) JOINING else this
    fun complete() = if (this == JOINING) JOINED else this
    fun leave() = OPEN
}
