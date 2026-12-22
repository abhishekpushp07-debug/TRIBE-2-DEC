package dev.tribe.app

import dev.tribe.contracts.ProblemCode

/** Why something did not work, in the few kinds that a person can do something about. `ui/FaultText.kt` has the words. */
internal sealed interface Fault {
    /** The phone has no network. */
    data object Offline : Fault

    /** A Wi-Fi that wants a sign-in page first. */
    data object WifiLogin : Fault

    /** A network, but no answer in time. */
    data object Slow : Fault

    /** The server asks to come back later: many people are here, or this one asked too [often]. */
    data class Busy(val seconds: Long?, val often: Boolean = false) : Fault

    /** The server said no. [field] names the first field that it did not take. */
    data class Refused(val code: ProblemCode, val field: String? = null) : Fault

    data class Gone(val reason: GoneReason) : Fault

    /** An answer or a file that this app cannot read. */
    data object Unreadable : Fault
}
