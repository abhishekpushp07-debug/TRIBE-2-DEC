# P002-A.STORE · Start a private multipart upload

At 130fb4c the adapter could resume an upload with a known upload ID.
Five new cases failed before the adapter could open one. A valid size,
command key and expected per-part digests now lead to a fresh opaque
target in the private bucket. The proposed target and verified digest
list stay frozen while the actor-scoped claim commits and current
access is checked. The caller can reject a duplicate, stale or
uncertain reservation without any supplier call.

Only the private target and ACL reach the creation callback. A matching
reply returns a server record that the resume path accepts. Lost and
mismatched replies require reconciliation. The fixture observed one
attempt even when the reply was lost.

The local port assumes a trusted claim for the current actor and
original body. A stored record takes precedence over the candidate
target on repeat. The owner of that record still needs to persist
the result, recover after a crash and reconcile indeterminate starts.
No live SDK, outbox engine, storage service or public route was used.

The API and preview builds and lint passed. After restoration the
scoped command for [start.log](start.log) passed all 48 cases.

    node --test --test-reporter=spec apps/api/test/storage.test.mjs apps/api/test/storage-{put,resume,parts,pages,finish,access,delivery,start}.test.mjs

All [17 initiation defects](../P002-A.STORE.mut-storage-start/mutations.json),
[20 completion defects](../P002-A.STORE.mut-storage-delivery/mutations.json),
[12 access defects](../P002-A.STORE.mut-storage-access/mutations.json)
and [70 storage defects](../P002-A.STORE.mut-storage/mutations.json)
were caught. Each list binds the new module.
