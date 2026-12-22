# P002-A.G · Global problem filter

    node_modules/.bin/tsc -b apps/api
    node scripts/suite.mjs --dir apps/api/test --no-build

The red log recorded five failures before the change. A genuine missing
route was already a 404. Nest 400, 401 and 403 exceptions incorrectly became
500. Two unhandled failures passed private exception text to the logger.

problems.log covers six scoped HTTP cases on a temporary local Nest server
with the production filter and correlation middleware. The assertions check
status, content type, exact response fields and the correlation header.
The logger is intercepted before redaction. No credentials or database are
needed. The failure causes and submitted values stay out of the public body
and the log fields.

The application validator and explicit refusals still use sendProblem.
This pocket does not change its optional extension fields or generic
redaction. The existing filter.ts lint exclusion predates this change.
The API compiler and an explicit Prettier check cover that file.
Mutation checks and independent review remain open.
