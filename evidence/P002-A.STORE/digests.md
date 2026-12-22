# P002-A.STORE · Confirming the intended bytes on resume

R68 and R69 bind complete and paged signing to the server's original
checksums. The resume planner still supports size-only progress. Signing
requires a canonical SHA-256 value per part in the original record.
An existing part that lacks a matching verified digest ends this attempt
before any signature is requested. A missing part can be signed again
only for its recorded digest, even after the caller changes the array.

The five new checks failed before the change. The eight existing grant
cases passed. All 13 passed together after the change, including the
10,000-part example. The API and preview compiled. The final storage
command passed 32 cases and the bound run caught all 70 defects.

    node --test --test-reporter=spec apps/api/test/storage.test.mjs apps/api/test/storage-{put,resume,parts,pages,finish}.test.mjs
    node scripts/mutate.mjs specs/P002/defects/storage.json

No external provider was called. Verify the live SDK supplies trustworthy
checksums on ListParts. Confirm actor and asset access before granting a
request. Recovery from a conflict and the final SDK call remain open.
