# P002-A.I · Local readiness client

Generate the public operation with Node 24 after building the API.

    npm run -s contract:gen
    git diff --exit-code -- packages/contracts/openapi.json packages/contracts/src
    npm run -s contract:check
    node --test --test-reporter=spec packages/contracts/scripts/check.test.mjs packages/contracts/test/kotlin.test.mjs

The first three passed locally with an empty drift list. Six contract cases
passed in contract.log, including modified input and absent or edited output.
The generator uses the committed OpenAPI operation via the existing pipeline.
It rejects a replaced public GET, changed required fields and new unsupported
media or response shapes. Additional RFC 9457 members are ignored.

## JVM verification

Use JDK 21, Kotlin 2.5.0 and its standard library. The local run invoked
org.jetbrains.kotlin.cli.jvm.K2JVMCompiler with -Werror, -no-reflect and
-no-stdlib, with the standard library on the classpath. Equivalent commands
using the compiler distribution follow.

    kotlinc -Werror packages/contracts/src/kotlin/HealthClient.kt packages/contracts/test/HealthClientTest.kt -d .lint/readiness.jar
    kotlin -classpath .lint/readiness.jar dev.tribe.contracts.HealthClientTestKt

The fixture output and digest of the tested client are in jvm.log. No
emulator, provider credentials or real network were used.

## Required 503 interval

Both generator tests failed first in evidence/redlogs/P002-A.I.r2.log.
Run the two files below after regenerating and checking the contract.

    node --test --test-reporter=spec packages/contracts/test/kotlin.test.mjs packages/contracts/test/retry.test.mjs
    node scripts/mutate.mjs specs/P002/defects/retry.json

All seven cases passed with zero drift in retry.log. The first mutation
run caught five of six defects. A value of 0.5 also failed the lower bound,
so a missing integer check survived. Adding 1.5 caught it. The final run
caught all six in evidence/P002-A.I.mut-retry/mutations.json.

The compiler and JVM above checked synthetic replies and one real 503
from a local instance of the built API. Its database address pointed at
an unavailable loopback port. Node fetched /api/health, checked the problem
code, correlation header and five-second delay, then passed the HTTP status,
media type, Retry-After and parsed problem fields (type, title, status, code,
correlationId) as eight arguments to HealthClientTestKt. The JVM decoded
the problem and delay. The result and client digest are in retry.log.

## Handoff

P006-A.1O can include packages/contracts/src/kotlin as a source directory in
the app module. HealthClient accepts a suspend GET function taking a relative
path. Supply HTTP status, media type and the parsed JSON object in HealthResponse.
Pass the raw Retry-After in retryAfter, using null for an absent value and
a comma between duplicates. The client rejects a 503 without the required
delay. It exposes retryAfterSeconds on a valid 503 and schedules no retries.
The JSON parser must preserve boolean and integer types. A transport exception
propagates so cancellation and connectivity remain distinct from an invalid
HTTP response. The real OkHttp transport, emulator check and later endpoints
are pending. D-184's schema-source comparison and replacement of the legacy
web client remain separate. Stage mutation evidence and independent review are open.

## R65 · Additional response requirements

A successful GET or a declared error could gain a required header
without changing the client. The [first run](../redlogs/P002-A.I.r3.log)
reproduced the missing refusal. The generator now checks every
non-503 header in each response. It rejects references it cannot
resolve and any required flag other than an explicit false. Omitting
the flag still means optional. The 503 delay keeps its separate checks.

The [focused log](headers.log) records the five header cases in
retry.test.mjs followed by the empty contract drift report. Both
commands exited zero. The committed Kotlin output stayed unchanged.

    node --test --test-reporter=spec packages/contracts/test/retry.test.mjs
    npm run -s contract:check
    node scripts/mutate.mjs specs/P002/defects/retry.json

The initial run counted 12 of 14 defects. Both changes rejecting valid
optional headers threw ordinary errors. The pass case now explicitly
asserts successful generation as well as equal output. The [final
run](../P002-A.I.mut-retry/mutations.json) caught all 14 defects.
No API process, network, database or mobile device was needed.

## R86 · Public GET request inputs

The [initial run](../redlogs/P002-A.I.r4.log) reproduced five cases
where unsupported request changes went unnoticed. A document security
requirement now carries through unless an explicit empty operation
array clears it. Null cannot stand in for an omitted field. Path and
operation parameters must be absent or empty. A request body or an
unresolved reference at either level prevents generation.

The [focused log](inputs.log) records five request and five response
checks followed by the empty drift report. Both commands exited zero.

    node --test --test-reporter=spec packages/contracts/test/{health-inputs,retry}.test.mjs
    npm run -s contract:check
    git diff --exit-code HEAD -- packages/contracts/openapi.json packages/contracts/src
    node scripts/mutate.mjs specs/P002/defects/retry.json

Accepted inputs produced the committed HealthClient.kt byte for byte.
There was no change to the generated files or the Android transport.
The [bound run](../P002-A.I.mut-retry/mutations.json) caught all 29
defects, including 15 request variants. This checks the readiness
projection only. It does not resolve references or validate unrelated
OpenAPI operations.
