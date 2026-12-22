# P006-A.1P · Keep a retryable draft

An invalid PUT reply previously reached the draft constructor and could
throw. A version too large for writeUTF could clear the pending operation
in memory while the stored record was still pending. The new check runs
before either change. It preserves the body, operation ID and previous
version until a valid acknowledgement arrives. A denial still withdraws
the operation and retains the text.

The local record has a 65,535-byte modified UTF field for the version.
The [checks](android.log) cover an empty or blank reply, control characters,
ASCII, two-byte and three-byte units and supplementary pairs. A valid
quoted version is kept verbatim. Two-byte boundary coverage was added to
the focused pair before running the [acknowledgement mutations](../../P006-A.1P.mut-ack/mutations.json).
All mutations exercise the JVM code. The receipt's command strips the Java
package prefix when reporting JUnit assertion failures to the gate.

The debug build matches the previous signer. Its manifest has no Internet
permission. An injected sender supplied every reply. P012 owns actual
transfer and any additional wire-format rules. The total record size and
existing memory-only fallback are unchanged.

## Independent retries

An unavailable first upload previously consumed every online attempt.
Each attempted operation now yields to other pending drafts in the
same activation, even after an authorization timeout, lost reply or
transport failure. The next attempt still requires authorization.

DraftStore reuses its insertion order. Only an unchanged pending
revision can move to the back. The operation, expected version and
body stay together. Successful replies, denials, replacements and
account switches cannot reinsert the retired revision. The order
is local to this activation. Recovery reads the same encrypted files.

The [focused run](turns.log) covers four new rotation cases, six upload
cases and ten store cases. The combined mutation list includes seven
acknowledgement defects and six queue defects. A busy or offline check
leaves the order unchanged. This test uses local callbacks. Physical
network timing and P012 transfers remain open.

The first expanded run counted 12 of 13. Removing the retry call left
the attempted revision unused and produced no JUnit assertion. The
revised retry-first defect calls the same code for non-pending drafts
only. It leaves the Kotlin variable in use and tests the ordering rule.
