# P002-A.STORE · Private multipart completion input

R66 and R67 cover the input to step 4 of the resume flow in P001-A.N R3.
The five new cases failed on the missing operation in the r8 red log.
The implementation reads a fresh listing from marker zero. It matches
the private bucket, key and upload ID on every page. Each part must have
the planned length, its own expected SHA-256 value and an opaque ETag.
A missing receipt, a single gap or an interrupted second page prevents
the adapter from returning a manifest. The tests also change the server
record and the first receipt between pages to check snapshot behavior.

The listing is an offline fixture. P001-A.N documents SHA-256 for
UploadPart. Whether the SDK supplies a verified checksum for each
listed part still needs a live check. The adapter refuses completion
input without that evidence. The caller still owns the authorized
record and the access check. This pocket sends no object bytes and
makes no SDK completion call.

The API and preview builds passed. The storage test command for
`finish.log` runs against the restored sources.

    node --test --test-reporter=spec apps/api/test/storage.test.mjs apps/api/test/storage-{put,resume,parts,pages,finish}.test.mjs

Exit code 0. All 27 storage cases passed. The bound storage run caught
all 64 planted defects, including nine for this change.
