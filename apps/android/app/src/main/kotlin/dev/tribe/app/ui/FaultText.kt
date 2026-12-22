package dev.tribe.app.ui

import androidx.annotation.StringRes
import dev.tribe.app.Fault
import dev.tribe.app.R

/** One sentence for a fault: what is wrong and what to do. The app's own words, never the server's. */
@StringRes
internal fun Fault.text(): Int = when (this) {
    Fault.Offline -> R.string.ui_fault_offline
    Fault.WifiLogin -> R.string.ui_fault_wifi
    Fault.Slow -> R.string.ui_fault_slow
    is Fault.Busy -> if (often) R.string.problem_rate_limited else R.string.ui_fault_busy
    is Fault.Refused -> code.text()
    is Fault.Gone -> reason.text()
    Fault.Unreadable -> R.string.ui_fault_unreadable
}
