package dev.tribe.app.net

import dev.tribe.app.Fault
import dev.tribe.app.GoneReason
import dev.tribe.contracts.Answer
import dev.tribe.contracts.ProblemCode
import java.io.IOException

/** What a refusal of the server means for a person. */
internal fun Answer.Problem.fault(): Fault = when {
    status == 404 -> Fault.Gone(GoneReason.UNAVAILABLE)
    status == 410 -> Fault.Gone(GoneReason.of(reason))
    status == 429 || status == 503 -> Fault.Busy(retryAfterSeconds, often = code == ProblemCode.RATE_LIMITED)
    status in 200..299 -> Fault.Unreadable
    // Something in front of our server said it.
    status >= 500 && code == ProblemCode.UNKNOWN -> Fault.Busy(retryAfterSeconds)
    else -> Fault.Refused(code, issues.firstOrNull()?.path)
}

/** Why no answer came: [Network] knows whether there is a line at all. */
internal fun Network.fault(): Fault = when (this) {
    Network.NONE -> Fault.Offline
    Network.LOGIN -> Fault.WifiLogin
    Network.METERED, Network.OPEN -> Fault.Slow
}

/** The value, or why there is none: for a tap that has to know one thing. */
internal class Refusal(val fault: Fault) : IOException()
