# P002-A.H · Idempotency-Key

The HTTP handlers used one regular expression but the OpenAPI header only
described length. A client following the contract could supply characters
the API rejects. The API now owns the rule and exports it to OpenAPI.
All six command handlers use the same function. No operation sends a
request or obtains authority by validating an identifier.

## Reproduction

    node_modules/.bin/tsc -b apps/api
    node scripts/suite.mjs --dir packages/contracts/test --no-build
    npm run -s contract:gen
    git diff --exit-code -- packages/contracts/openapi.json packages/contracts/src
    npm run -s contract:check
    node --test --test-reporter=spec scripts/test/p007-contract.test.mjs

The Kotlin compiler and library match P002-A.I. Equivalent commands with
the Kotlin 2.5.0 distribution on JDK 21 follow.

    kotlinc -Werror packages/contracts/src/kotlin/IdempotencyKey.kt packages/contracts/test/IdempotencyKeyTest.kt -d .lint/idempotency.jar
    kotlin -classpath .lint/idempotency.jar dev.tribe.contracts.IdempotencyKeyTestKt

Both languages accepted the original 8 and 128 character boundary strings
and rejected missing, short, long, whitespace, punctuation and non-ASCII
values. The generated file lives next to the health client. No Android app
source changed. P012 can validate its queued identifier before a transfer.
No sign-in, transfer, provider or external account was exercised.

The existing lint exclusions for auth.ts and openapi.ts predate this work.
The API compiler checked them. The shared rule and generator are linted.
Mutation checks, independent review and the other input contracts remain open.
