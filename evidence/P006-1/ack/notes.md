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
the focused pair before running the [seven mutations](../../P006-A.1P.mut-ack/mutations.json).
All mutations exercise the JVM code. The receipt's command strips the Java
package prefix when reporting JUnit assertion failures to the gate.

The debug build matches the previous signer. Its manifest has no Internet
permission. An injected sender supplied every reply. P012 owns actual
transfer and any additional wire-format rules. The total record size and
existing memory-only fallback are unchanged.
