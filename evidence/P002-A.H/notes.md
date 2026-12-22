# P002-A.H · Recovery note storage

The [previous run](../redlogs/P002-A.H.r2.log) accepted a NUL byte into
the recovery command. PostgreSQL rejected it and the request returned
HTTP 500. An isolated surrogate can be replaced during UTF-8 encoding.
The input rule now allows only Unicode scalar values other than U+0000.
Apply the published OpenAPI pattern in Unicode mode.

The [four focused cases](notes.log) used a disposable PostgreSQL 18.7
clone, a local issuer and a synthetic account. The NUL, a lone high
surrogate and a lone low surrogate each returned 400 with the path
`note` and code `invalid_format`. Reusing the same key with 499 Hindi
code points and one emoji returned 202. The authenticated actor read
the exact original note back. A 501st code point was rejected. The
existing omitted-note, conflict and second-account checks also passed.

Zod 4.6.7 counts code points near the length boundary. No custom counter
is needed. Spaces, newlines and the literal replacement character are
preserved. This changes neither the database nor the response schema.

All [nine body mutations](../P002-A.F.mut-bodies/mutations.json) were
caught. The [eight lifetime mutations](../P002-A.K.mut-lifetimes/mutations.json)
were rechecked because their receipt binds the updated HTTP fixture.

Two copies of the synthetic address in the original assertion output
were redacted before publication. The unredacted log SHA-256 is
`b7ba3d674d3d07621dcd658fd4bfefef0d9e3f2d11bebe4f9e0e4b84c439b597`.
