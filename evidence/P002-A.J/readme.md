# P002-A.J · Structured request logs

Six synthetic cases failed at the preceding checkpoint and now pass. The
request fixture invokes the real middleware with a response double, checks
the header and parses the resulting JSON. The logger cases use synthetic
values only. The account event test checks the three call sites in source.
It performs no sign-in. The boot test exercises the reporter in isolation.

## Reproduction

    node_modules/.bin/tsc -b apps/api
    node --test --test-reporter=spec apps/api/test/logging.test.mjs
    node scripts/suite.mjs --dir apps/api/test --no-build

The test name check passed all 12 cases. The six existing problem cases
also exercise this middleware using a local loopback fixture. No public
service, provider or real account was used.

The four production files have existing lint exclusions. The compiler checked
them and the formatter checked log.ts. Mutation evidence and independent
review remain open. The P005 output scanner is a separate pocket.
