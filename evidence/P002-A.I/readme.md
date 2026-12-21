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

## Handoff

P006-A.1O can include packages/contracts/src/kotlin as a source directory in
the app module. HealthClient accepts a suspend GET function taking a relative
path. Supply HTTP status, media type and the parsed JSON object in HealthResponse.
The JSON parser must preserve boolean and integer types. A transport exception
propagates so cancellation and connectivity remain distinct from an invalid
HTTP response. The real OkHttp transport, emulator check and later endpoints
are pending. D-184's schema-source comparison and replacement of the legacy
web client remain separate. Stage mutation evidence and independent review are open.
