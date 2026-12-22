# P002-A.STORE · Reading the upload inventory

R63 and R64. The missing operation failed four cases before implementation.
The first design placed the numeric helper in another API part. The lint
boundary kept it private to storage instead. The r7 red log records the
same four cases against the clean 3ed1e9d source and final file paths.

The SDK adapter must return normalized pages for the specified private
bucket, object key, upload ID and marker. An initial marker of zero means
no previous part. The final page has no continuation. Each non-final
page must advance to its last part number. A page for a different target
or an interrupted listing returns unavailable, with no partial grant.
A ten-page listing containing 10,000 parts left no gaps. Gaps in a
two-page example stayed bound to the original upload after the input
record changed. The API issues a grant only when explicitly requested.

The normal and preview builds compiled. The preview module loaded from
the compiled output. The attached log is the clean run after mutation.

    node --test --test-reporter=spec apps/api/test/storage.test.mjs apps/api/test/storage-{put,resume,parts,pages}.test.mjs

Exit code 0. All 22 storage checks passed and all 55 bound defects were
caught. No remote calls or uploaded bytes. Real SDK normalization,
authorization and quota checks, ETags and completion remain open.
