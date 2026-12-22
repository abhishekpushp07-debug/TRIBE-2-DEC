# P002-A.STORE · Public image publication

The API exchanges object references and SHA-256 digests. Only an
authorized public revision can reach the processor. It writes a
private derivative under a new 128-bit key. Public access requires
a receipt for that target with the expected source and checksum,
metadata removal, re-encoding, verified format and a digest for the
result. Neither the storage permissions of the original nor any file
bytes are passed through the app server.

The publication claim must reserve its target before dispatch. The
fixture lets only one of two concurrent requests proceed. A second
committed step reserves the output digest. The current feature must
still allow the exact image before exposing it. After a public-read
acknowledgement the feature must attach the link conditionally.

## Operating limits

- An uncertain acknowledgement can mean the object is already public.
  Withholding a key cannot undo an access change. Reconcile against the
  committed target and digest before retry. A superseded publication
  must be retired through publicCopyRemoval, including the CDN purge.
  Never reuse a key. Retain the status until the supplier settles.
- The durable claim, visibility transaction, immutable object write and
  provider checks remain integration work. The local processor fixture
  confirms the required receipt fields. It performs no real encoding,
  storage writes or metadata inspection. Measure CPU and decide hosting
  under D-225 before adding a component.
- Eight initial assertions failed at 2825cdbd. The scoped runner
  registered only this file. After restoring the planted changes the
  following build and eight cases passed. See [publication.log](publication.log).

    node_modules/.bin/tsc -b apps/api
    node --test --test-reporter=spec apps/api/test/storage-publication.test.mjs
    node scripts/mutate.mjs specs/P002/defects/storage-publication.json
