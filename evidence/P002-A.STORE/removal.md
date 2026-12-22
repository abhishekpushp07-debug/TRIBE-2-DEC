# P002-A.STORE · Retire one public copy

At c36cfa94 the storage adapter had no public retirement operation.
Seven new cases failed. The replacement always targets the old public
key, even after the feature changes its pointer to the next photo.
The fixture supplied both configured buckets and tried to supply a
different bucket and a wildcard as part of the job. Neither reached
the origin or cache operation. A refused or stale claim sent nothing.

The origin must confirm this public key as removed or already absent.
The feature records that result durably before the first purge. An
unconfirmed origin step leaves the deletion for reconciliation.
A committed deletion permits a purge-only retry. A lost response to
the purge leaves only that step for reconciliation. An accepted path
purge cannot establish when the last edge stops serving the photo.

Use a fresh key for every public revision. Keep the public edge TTL
at one hour and both buckets unversioned per D-225. The normalized
internal path starts with a single slash. P001-A.N documents a path
purge without specifying the supplier wire representation or a latency.
The actual gateway must verify those details. This test uses in-memory
claims and receipts. It neither changes a bucket nor deletes a real file.
Visibility transactions, committed claims, the real dispatch adapter
and reconciliation after a crash still belong to their integration work.

The new receipt is from an isolated copy of the same sources. Check
each input blob, including the list, against the final tree. The other
four receipts bind the changed storage export. After all sources are
restored, run the scoped command for [removal.log](removal.log).

    node --test --test-reporter=spec apps/api/test/storage.test.mjs apps/api/test/storage-{put,resume,parts,pages,finish,access,delivery,start,removal}.test.mjs
