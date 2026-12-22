# P002-A.O · JSON media types

The previous admission rule allowed structured JSON while the parser
read only ordinary JSON. In the initial run, all three assertions failed
for application/vnd.tribe+json. The middleware now uses the same media
list for both steps.

A loopback-only Express fixture checks the compiled middleware with both
content types. The request contains Hindi text and whitespace. At 65,536
UTF-8 bytes the parsed object and original message both match. At 65,537
bytes the response is 413 with the configured limit. Bad JSON returns 400,
plain text returns 415 and an empty POST needs no content type.

    node_modules/.bin/tsc -b apps/api
    node --test --test-reporter=spec apps/api/test/body.test.mjs

The fixture has no service dependencies or stored user data. It closes
its temporary HTTP listener on completion. No provider signature or
deployed proxy was involved. The compiler checked http.ts. Existing
lint exclusions still apply. Mutation evidence and review remain open.
