# P002-A.M · Shutdown admission

The two cases first failed on a late arrival increasing the grace count
from one to two and a missing no-store header. They now pass. One A.J
regression case covers logging in the changed close handler.

The fixture runs the compiled middleware in Express with in-memory HTTP
objects. It holds an admitted response open, flips the same draining flag
as the signal handler and checks the remaining count before and after each
close. The second case reads the body passed to the HTTP response and
checks the exact problem, correlation ID, retry and privacy headers.

## Reproduction

    node_modules/.bin/tsc -b apps/api
    node --test --test-reporter=spec apps/api/test/drain.test.mjs
    node --test --test-reporter=spec --test-name-pattern="P002-A.J request logs only" apps/api/test/logging.test.mjs

The scoped name check covered the two drain cases. The compiler checked
http.ts, which has an existing lint exclusion. No listener, timers or
database were started. Signal delivery and actual process exit belong to
the existing integration case. Independent review remains open.
